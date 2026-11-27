/* Link between the stub Freeciv client and the phone interface in the WebView.
 *
 * The client thread owns all game state. The interface sends tab-separated command lines,
 * the client answers with JSON lines. After network activity the state is compared with
 * what the interface already has, and only the differences are sent. */
#ifdef HAVE_CONFIG_H
#include <fc_config.h>
#endif

#include <dirent.h>
#ifdef __ANDROID__
#include <jni.h>
#include <android/log.h>
#endif
#include <pthread.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/select.h>
#include <time.h>
#include <unistd.h>

/* utility */
#include "fcintl.h"
#include "string_vector.h"
#include "log.h"
#include "mem.h"
#include "shared.h"
#include "support.h"
/* common */
#include "actions.h"
#include "aicore/pf_tools.h"
#include "calendar.h"
#include "diptreaty.h"
#include "effects.h"
#include "style.h"
#include "aicore/path_finding.h"
#include "city.h"
#include "game.h"
#include "government.h"
#include "improvement.h"
#include "map.h"
#include "movement.h"
#include "nation.h"
#include "packets.h"
#include "player.h"
#include "research.h"
#include "rgbcolor.h"
#include "specialist.h"
#include "tech.h"
#include "terrain.h"
#include "unit.h"
#include "unitlist.h"
#include "unittype.h"
#include "version.h"
#include "worklist.h"
/* client */
#include "agents/cma_core.h"
#include "agents/cma_fec.h"
#include "chatline_common.h"
#include "citydlg_common.h"
#include "helpdata.h"
#include "client_main.h"
#include "climap.h"
#include "climisc.h"
#include "clinet.h"
#include "connectdlg_common.h"
#include "control.h"
#include "messagewin_common.h"
#include "goto.h"
#include "gui_cbsetter.h"
#include "mapctrl_common.h"
#include "packhand.h"
#include "pages_g.h"
#include "text.h"

#include "bridge.h"

#define TAG "FreecivBridge"
#ifdef __ANDROID__
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, TAG, __VA_ARGS__)
#else
#define LOGI(...) log_verbose(__VA_ARGS__)
#endif
#define FLUSH_MS 120

#ifdef __ANDROID__
static JNIEnv *jenv;
static jclass jcls;
static jmethodID jevent;
#else
/* The app on other systems (iOS, the desktop test host) receives JSON lines here */
static void (*event_sink)(const char *json, size_t len);
#endif
static int wake_pipe[2] = {-1, -1};
static pthread_mutex_t cmd_lock = PTHREAD_MUTEX_INITIALIZER;
static struct cmd { struct cmd *next; char *line; } *cmd_head, *cmd_tail;
static int net_fd = -1;
static struct idle { struct idle *next; void (*cb)(void *); void *data; } *idle_head, *idle_tail;
static bool dirty = FALSE;
static int current_page = PAGE_MAIN;
static bool rules_sent = FALSE;
static char rules_id[128];

/* What the new game screen asked for, applied once the server has answered */
static struct {
  bool waiting;
  bool configured;
  int nation;
  char commands[2048];
  char load[512];
} setup;

/* ---------- Output ---------- */

struct sb { char *s; size_t n, cap; };
#define SB_INIT {NULL, 0, 0}

static void sb_add(struct sb *a, const char *fmt, ...)
{
  for (;;) {
    va_list ap;
    int w;

    if (a->cap - a->n < 64) {
      a->cap = a->cap ? a->cap * 2 : 1024;
      a->s = fc_realloc(a->s, a->cap);
    }
    va_start(ap, fmt);
    w = vsnprintf(a->s + a->n, a->cap - a->n, fmt, ap);
    va_end(ap);
    if ((size_t) w < a->cap - a->n) {
      a->n += w;
      return;
    }
    a->cap *= 2;
    a->s = fc_realloc(a->s, a->cap);
  }
}

static const char *sb_str(struct sb *a)
{
  return a->s != NULL ? a->s : "";
}

static void sb_clear(struct sb *a)
{
  a->n = 0;
  if (a->s != NULL) {
    a->s[0] = '\0';
  }
}

static void sb_free(struct sb *a)
{
  free(a->s);
  a->s = NULL;
  a->n = a->cap = 0;
}

static void emit(const char *json)
{
#ifdef __ANDROID__
  jsize len = strlen(json);
  jbyteArray arr = (*jenv)->NewByteArray(jenv, len);

  (*jenv)->SetByteArrayRegion(jenv, arr, 0, len, (const jbyte *) json);
  (*jenv)->CallStaticVoidMethod(jenv, jcls, jevent, arr);
  (*jenv)->DeleteLocalRef(jenv, arr);
#else
  if (event_sink != NULL) {
    event_sink(json, strlen(json));
  }
#endif
}

static void js(struct sb *a, const char *s)
{
  sb_add(a, "\"");
  for (; s != NULL && *s != '\0'; s++) {
    unsigned char ch = *s;

    if (ch == '"' || ch == '\\') {
      sb_add(a, "\\%c", ch);
    } else if (ch == '\n') {
      sb_add(a, "\\n");
    } else if (ch < 0x20) {
      sb_add(a, " ");
    } else {
      sb_add(a, "%c", ch);
    }
  }
  sb_add(a, "\"");
}

static void kv(struct sb *a, const char *key, const char *value)
{
  sb_add(a, "\"%s\":", key);
  js(a, value);
  sb_add(a, ",");
}

static void close_obj(struct sb *a, const char *end)
{
  /* Lists and objects are written with a trailing comma, dropped here */
  if (a->n > 0 && a->s[a->n - 1] == ',') {
    a->s[--a->n] = '\0';
  }
  sb_add(a, "%s", end);
}

static void emitf(const char *fmt, ...)
{
  char buf[1024];
  va_list ap;

  va_start(ap, fmt);
  fc_vsnprintf(buf, sizeof(buf), fmt, ap);
  va_end(ap);
  emit(buf);
}

/* ---------- Rules ---------- */

static void send_tech_req(struct sb *a, const struct requirement_vector *reqs)
{
  sb_add(a, "\"tech\":[");
  requirement_vector_iterate(reqs, preq) {
    if (preq->source.kind == VUT_ADVANCE && preq->present) {
      sb_add(a, "%d,", advance_number(preq->source.value.advance));
    }
  } requirement_vector_iterate_end;
  close_obj(a, "],");
}

static void send_rules(void)
{
  struct sb a = SB_INIT;

  sb_add(&a, "{\"t\":\"rules\",\"frag\":%d,\"terrains\":[", SINGLE_MOVE);
  terrain_type_iterate(pterrain) {
    sb_add(&a, "{\"id\":%d,", terrain_number(pterrain));
    kv(&a, "rule", terrain_rule_name(pterrain));
    kv(&a, "name", terrain_name_translation(pterrain));
    sb_add(&a, "\"cost\":%d,\"ocean\":%d,\"y\":[%d,%d,%d]},", pterrain->movement_cost,
             is_ocean(pterrain) ? 1 : 0,
             pterrain->output[O_FOOD], pterrain->output[O_SHIELD], pterrain->output[O_TRADE]);
  } terrain_type_iterate_end;
  close_obj(&a, "],\"extras\":[");
  extra_type_iterate(pextra) {
    sb_add(&a, "{\"id\":%d,", extra_number(pextra));
    kv(&a, "rule", extra_rule_name(pextra));
    kv(&a, "name", extra_name_translation(pextra));
    sb_add(&a, "\"cat\":%d},", pextra->category);
  } extra_type_iterate_end;
  close_obj(&a, "],\"units\":[");
  unit_type_iterate(put) {
    sb_add(&a, "{\"id\":%d,", utype_number(put));
    kv(&a, "rule", utype_rule_name(put));
    kv(&a, "name", utype_name_translation(put));
    sb_add(&a, "\"att\":%d,\"def\":%d,\"hp\":%d,\"fp\":%d,\"moves\":%d,\"cost\":%d,\"pop\":%d,\"vision\":%d,\"cls\":",
             put->attack_strength, put->defense_strength, put->hp, put->firepower,
             put->move_rate / SINGLE_MOVE, utype_build_shield_cost_base(put), put->pop_cost,
             put->vision_radius_sq);
    js(&a, uclass_rule_name(utype_class(put)));
    sb_add(&a, ",\"settle\":%d,\"work\":%d,\"mil\":%d,",
             utype_can_do_action(put, ACTION_FOUND_CITY) ? 1 : 0,
             utype_has_flag(put, UTYF_SETTLERS) ? 1 : 0,
             put->attack_strength > 0 ? 1 : 0);
    send_tech_req(&a, &put->build_reqs);
    close_obj(&a, "},");
  } unit_type_iterate_end;
  close_obj(&a, "],\"buildings\":[");
  improvement_iterate(pimp) {
    sb_add(&a, "{\"id\":%d,", improvement_number(pimp));
    kv(&a, "rule", improvement_rule_name(pimp));
    kv(&a, "name", improvement_name_translation(pimp));
    sb_add(&a, "\"cost\":%d,\"upkeep\":%d,\"wonder\":%d,\"genus\":%d,", impr_base_build_shield_cost(pimp),
             pimp->upkeep, is_wonder(pimp) ? 1 : 0, pimp->genus);
    /* The ruleset's first paragraph says what the building does; the interface shortens it */
    kv(&a, "desc", pimp->helptext != NULL && strvec_size(pimp->helptext) > 0
                   ? _(strvec_get(pimp->helptext, 0)) : "");
    send_tech_req(&a, &pimp->reqs);
    close_obj(&a, "},");
  } improvement_iterate_end;
  close_obj(&a, "],\"vets\":[");
  if (game.veteran != NULL) {
    int i;

    for (i = 0; i < game.veteran->levels; i++) {
      const struct veteran_level *v = &game.veteran->definitions[i];

      sb_add(&a, "{");
      kv(&a, "name", name_translation_get(&v->name));
      sb_add(&a, "\"power\":%d},", v->power_fact);
    }
  }
  close_obj(&a, "],\"techs\":[");
  advance_iterate(padv) {
    Tech_type_id id = advance_number(padv), r1 = advance_required(id, AR_ONE), r2 = advance_required(id, AR_TWO);

    sb_add(&a, "{\"id\":%d,", id);
    kv(&a, "rule", advance_rule_name(padv));
    kv(&a, "name", advance_name_translation(padv));
    sb_add(&a, "\"req\":[");
    if (r1 != A_NONE && r1 != A_LAST) {
      sb_add(&a, "%d,", r1);
    }
    if (r2 != A_NONE && r2 != A_LAST) {
      sb_add(&a, "%d,", r2);
    }
    close_obj(&a, "]},");
  } advance_iterate_end;
  close_obj(&a, "],\"govs\":[");
  governments_iterate(pgov) {
    sb_add(&a, "{\"id\":%d,", government_number(pgov));
    kv(&a, "rule", government_rule_name(pgov));
    kv(&a, "name", government_name_translation(pgov));
    close_obj(&a, "},");
  } governments_iterate_end;
  close_obj(&a, "],\"specialists\":[");
  specialist_type_iterate(sp) {
    struct specialist *s = specialist_by_number(sp);

    sb_add(&a, "{\"id\":%d,", sp);
    kv(&a, "rule", specialist_rule_name(s));
    kv(&a, "name", specialist_plural_translation(s));
    close_obj(&a, "},");
  } specialist_type_iterate_end;
  close_obj(&a, "],\"nations\":[");
  nations_iterate(pn) {
    if (!is_nation_playable(pn)) {
      continue;
    }
    sb_add(&a, "{\"id\":%d,", nation_number(pn));
    kv(&a, "rule", nation_rule_name(pn));
    kv(&a, "name", nation_plural_translation(pn));
    kv(&a, "adj", nation_adjective_translation(pn));
    kv(&a, "flag", pn->flag_graphic_str);
    sb_add(&a, "\"leaders\":[");
    nation_leader_list_iterate(nation_leaders(pn), pl) {
      js(&a, nation_leader_name(pl));
      sb_add(&a, ",");
    } nation_leader_list_iterate_end;
    close_obj(&a, "],\"groups\":[");
    {
      bool modern = FALSE;

      nation_group_list_iterate(pn->groups, pg) {
        js(&a, nation_group_name_translation(pg));
        sb_add(&a, ",");
        /* Today's countries: in the iOS app they come with the full version */
        if (fc_strcasecmp(nation_group_rule_name(pg), "Modern") == 0) {
          modern = TRUE;
        }
      } nation_group_list_iterate_end;
      close_obj(&a, "],");
      sb_add(&a, "\"modern\":%d},", modern ? 1 : 0);
    }
  } nations_iterate_end;
  close_obj(&a, "]}");
  emit(sb_str(&a));
  sb_free(&a);
}

/* ---------- State comparison ---------- */

#define TAB_SIZE 16384
struct sync_entry { int id; uint32_t sig; unsigned gen; };
static struct sync_entry units_tab[TAB_SIZE], cities_tab[TAB_SIZE], players_tab[512];
static uint32_t *tile_sigs;
static int tile_sigs_n;
static uint32_t game_sig, me_sig, research_sig;
static int last_focus = -1;
static unsigned generation = 1;

static uint32_t fnv(const char *s)
{
  uint32_t h = 2166136261u;

  for (; *s != '\0'; s++) {
    h = (h ^ (unsigned char) *s) * 16777619u;
  }
  return h ? h : 1;
}

/* Returns TRUE when this id's signature changed since last time */
static bool tab_update(struct sync_entry *tab, int size, int id, uint32_t sig)
{
  int i = ((unsigned) id * 2654435761u) % size;

  for (;;) {
    if (tab[i].gen == 0) {
      tab[i].id = id; tab[i].sig = sig; tab[i].gen = generation;
      return TRUE;
    }
    if (tab[i].id == id) {
      bool changed = tab[i].sig != sig;

      tab[i].sig = sig; tab[i].gen = generation;
      return changed;
    }
    i = (i + 1) % size;
  }
}

static void reset_sync(void)
{
  memset(units_tab, 0, sizeof(units_tab));
  memset(cities_tab, 0, sizeof(cities_tab));
  memset(players_tab, 0, sizeof(players_tab));
  free(tile_sigs);
  tile_sigs = NULL;
  tile_sigs_n = 0;
  game_sig = me_sig = research_sig = 0;
  last_focus = -1;
}

/* Sends ids that were not seen this round, and forgets them */
static void send_gone(struct sync_entry *tab, int size, const char *kind)
{
  struct sb a = SB_INIT;
  bool any = FALSE;
  int i;
  struct sync_entry *copy = NULL;
  int live = 0;

  sb_add(&a, "{\"t\":\"gone\",\"kind\":\"%s\",\"ids\":[", kind);
  for (i = 0; i < size; i++) {
    if (tab[i].gen != 0 && tab[i].gen != generation) {
      sb_add(&a, "%d,", tab[i].id);
      any = TRUE;
    }
  }
  if (any) {
    /* Probe chains break when entries vanish, so rebuild without them */
    copy = fc_malloc(sizeof(*copy) * size);
    memcpy(copy, tab, sizeof(*copy) * size);
    memset(tab, 0, sizeof(*tab) * size);
    for (i = 0; i < size; i++) {
      if (copy[i].gen == generation) {
        int j = ((unsigned) copy[i].id * 2654435761u) % size;

        while (tab[j].gen != 0) {
          j = (j + 1) % size;
        }
        tab[j] = copy[i];
        live++;
      }
    }
    free(copy);
    close_obj(&a, "]}");
    emit(sb_str(&a));
  }
  sb_free(&a);
}

static void sync_tiles(void)
{
  struct sb out = SB_INIT, one = SB_INIT;
  int n = wld.map.xsize * wld.map.ysize, count = 0;

  if (n <= 0) {
    return;
  }
  if (tile_sigs_n != n) {
    free(tile_sigs);
    tile_sigs = fc_calloc(n, sizeof(*tile_sigs));
    tile_sigs_n = n;
    emitf("{\"t\":\"map\",\"w\":%d,\"h\":%d}", wld.map.xsize, wld.map.ysize);
  }
  sb_add(&out, "{\"t\":\"tiles\",\"d\":[");
  whole_map_iterate(&(wld.map), ptile) {
    int idx = tile_index(ptile), x, y;
    enum known_type known = client_tile_get_known(ptile);
    uint32_t sig;
    const struct terrain *pterrain = tile_terrain(ptile);

    if (known == TILE_UNKNOWN || pterrain == NULL) {
      continue;
    }
    /* This runs for every tile several times a second during other players' turns,
     * so the comparison uses raw data and text is built only for real changes. */
    {
      const unsigned char *vec = (const unsigned char *) ptile->extras.vec;
      struct player *owner = tile_owner(ptile);
      size_t b;

      sig = 2166136261u;
      sig = (sig ^ (uint32_t) terrain_number(pterrain)) * 16777619u;
      sig = (sig ^ (uint32_t) known) * 16777619u;
      sig = (sig ^ (uint32_t) (owner != NULL ? player_number(owner) + 1 : 0)) * 16777619u;
      for (b = 0; b < sizeof(ptile->extras.vec); b++) {
        sig = (sig ^ vec[b]) * 16777619u;
      }
      if (sig == 0) {
        sig = 1;
      }
    }
    if (sig == tile_sigs[idx]) {
      continue;
    }
    tile_sigs[idx] = sig;
    index_to_map_pos(&x, &y, idx);
    sb_clear(&one);
    sb_add(&one, "[%d,%d,%d,%d,%d,[", x, y, terrain_number(pterrain), known == TILE_KNOWN_SEEN ? 2 : 1,
           tile_owner(ptile) != NULL ? player_number(tile_owner(ptile)) : -1);
    extra_type_iterate(pextra) {
      if (tile_has_extra(ptile, pextra)) {
        sb_add(&one, "%d,", extra_number(pextra));
      }
    } extra_type_iterate_end;
    /* What the tile gives before any city's own bonuses or government penalties */
    close_obj(&one, "],");
    sb_add(&one, "[%d,%d,%d]],", city_tile_output(NULL, ptile, FALSE, O_FOOD),
           city_tile_output(NULL, ptile, FALSE, O_SHIELD), city_tile_output(NULL, ptile, FALSE, O_TRADE));
    sb_add(&out, "%s", sb_str(&one));
    if (++count >= 400) {
      close_obj(&out, "]}");
      emit(sb_str(&out));
      sb_clear(&out);
      sb_add(&out, "{\"t\":\"tiles\",\"d\":[");
      count = 0;
    }
  } whole_map_iterate_end;
  if (count > 0) {
    close_obj(&out, "]}");
    emit(sb_str(&out));
  }
  sb_free(&out);
  sb_free(&one);
}

static void unit_json(struct sb *a, struct unit *u)
{
  struct tile *t = unit_tile(u);
  int x = -1, y = -1;

  if (t != NULL) {
    index_to_map_pos(&x, &y, tile_index(t));
  }
  sb_add(a, "{\"id\":%d,\"type\":%d,\"o\":%d,\"x\":%d,\"y\":%d,\"mf\":%d,\"hp\":%d,\"vet\":%d,\"act\":%d,\"hc\":%d,\"ssa\":%d,\"ord\":%d,\"done\":%d,\"fuel\":%d,\"in\":%d}",
           u->id, utype_number(unit_type_get(u)), player_number(unit_owner(u)), x, y, u->moves_left, u->hp,
           u->veteran, u->activity, u->homecity, u->ssa_controller, u->has_orders ? 1 : 0, u->done_moving ? 1 : 0,
           u->fuel, u->transporter != NULL ? u->transporter->id : 0);
}

static uint32_t can_sig;
static void sync_can(struct unit *u);

static void sync_units(void)
{
  struct sb out = SB_INIT, one = SB_INIT;
  int count = 0;

  struct unit *changed[64];
  int nchanged = 0, i;

  sb_add(&out, "{\"t\":\"units\",\"d\":[");
  players_iterate(pp) {
    unit_list_iterate(pp->units, u) {
      sb_clear(&one);
      unit_json(&one, u);
      if (tab_update(units_tab, TAB_SIZE, u->id, fnv(sb_str(&one)))) {
        sb_add(&out, "%s,", sb_str(&one));
        count++;
        changed[nchanged < 64 ? nchanged++ : 63] = u;
      }
    } unit_list_iterate_end;
  } players_iterate_end;
  if (count > 0) {
    close_obj(&out, "]}");
    emit(sb_str(&out));
  }
  sb_free(&out);
  sb_free(&one);
  /* Orders travel with the unit, so its card is complete the moment it is selected */
  for (i = 0; i < nchanged; i++) {
    can_sig = 0;
    sync_can(changed[i]);
  }
  send_gone(units_tab, TAB_SIZE, "units");
}

static void production_json(struct sb *a, const struct universal *tgt)
{
  sb_add(a, "{\"u\":%d,\"k\":%d}", tgt->kind == VUT_UTYPE ? 1 : 0,
           tgt->kind == VUT_UTYPE ? utype_number(tgt->value.utype) : improvement_number(tgt->value.building));
}


/* The goal the citizen governor works for, and the one the server picks production for */
static const char *cma_goal(const struct city *c)
{
  struct cm_parameter p;

  if (!cma_is_city_under_agent(c, &p)) {
    return "";
  }
  return p.factor[O_SHIELD] == 10 ? "shields" : p.factor[O_SCIENCE] == 10 ? "sci"
         : p.factor[O_GOLD] == 10 ? "gold" : "food";
}

static const char *server_goal(const struct city *c)
{
  return is_city_option_set(c, CITYO_GOV_FOOD) ? "food" : is_city_option_set(c, CITYO_GOV_SHIELDS) ? "shields"
         : is_city_option_set(c, CITYO_GOV_SCIENCE) ? "sci" : is_city_option_set(c, CITYO_GOV_GOLD) ? "gold" : "";
}

static void send_city_goal(struct city *c, const char *goal)
{
  bv_city_options o = c->city_options;

  BV_CLR(o, CITYO_GOV_FOOD);
  BV_CLR(o, CITYO_GOV_SHIELDS);
  BV_CLR(o, CITYO_GOV_SCIENCE);
  BV_CLR(o, CITYO_GOV_GOLD);
  if (goal[0] != '\0') {
    BV_SET(o, strcmp(goal, "food") == 0 ? CITYO_GOV_FOOD : strcmp(goal, "shields") == 0 ? CITYO_GOV_SHIELDS
           : strcmp(goal, "sci") == 0 ? CITYO_GOV_SCIENCE : CITYO_GOV_GOLD);
  }
  /* The interface sees it at once, so a city update on its way can't look like the governor gave up */
  c->city_options = o;
  dsend_packet_city_options_req(&client.conn, c->id, o, c->wlcb);
}

/* The governor works for its goal and keeps the city growing. If the city can't do that it settles for
   not starving, then for anything at all, so the governor doesn't give up on its own. */
static void cma_apply(struct city *c, const char *goal)
{
  static const int food_limits[] = {1, 0, -1000};
  struct cm_parameter p;
  struct cm_result *res = cm_result_new(c);
  size_t i;

  cm_init_parameter(&p);
  p.require_happy = FALSE;
  p.allow_disorder = FALSE;
  p.allow_specialists = TRUE;
  output_type_iterate(o) {
    p.minimal_surplus[o] = -1000; /* The parameter is stored in 16 bits */
    p.factor[o] = 1;
  } output_type_iterate_end;
  p.factor[strcmp(goal, "food") == 0 ? O_FOOD : strcmp(goal, "shields") == 0 ? O_SHIELD
           : strcmp(goal, "sci") == 0 ? O_SCIENCE : O_GOLD] = 10;
  p.happy_factor = 2;
  for (i = 0; i < ARRAY_SIZE(food_limits); i++) {
    p.minimal_surplus[O_FOOD] = food_limits[i];
    cm_clear_cache(c);
    cm_query_result(c, &p, res, FALSE);
    if (res->found_a_valid) {
      cma_put_city_under_agent(c, &p);
      break;
    }
  }
  cm_result_destroy(res);
}

static void city_json(struct sb *a, struct city *c, bool mine)
{
  int x, y;

  index_to_map_pos(&x, &y, tile_index(city_tile(c)));
  sb_add(a, "{\"id\":%d,\"o\":%d,\"x\":%d,\"y\":%d,\"size\":%d,\"walled\":%d,\"cap\":%d,\"occ\":%d,", c->id, player_number(city_owner(c)), x, y, city_size_get(c),
         c->client.walls, is_capital(c) ? 1 : 0, c->client.occupied ? 1 : 0);
  kv(a, "name", city_name_get(c));
  if (mine) {
    sb_add(a, "\"food\":%d,\"shields\":%d,\"surplus\":[%d,%d,%d],\"prod\":[%d,%d,%d],\"gold\":%d,\"sci\":%d,\"lux\":%d,\"waste\":%d,\"grow\":%d,\"turns\":%d,\"buy\":%d,\"bought\":%d,"
             "\"happy\":%d,\"content\":%d,\"unhappy\":%d,\"angry\":%d,\"disorder\":%d,\"celebrate\":%d,\"cma\":%d,\"goal\":\"%s\",\"gov\":\"%s\",\"prodName\":",
             c->food_stock, c->shield_stock, c->surplus[O_FOOD], c->surplus[O_SHIELD], c->surplus[O_TRADE],
             c->prod[O_FOOD], c->prod[O_SHIELD], c->prod[O_TRADE], c->surplus[O_GOLD], c->surplus[O_SCIENCE], c->surplus[O_LUXURY],
             c->waste[O_SHIELD], city_turns_to_grow(c), city_production_turns_to_build(c, TRUE),
             c->client.buy_cost, c->did_buy ? 1 : 0,
             c->feel[CITIZEN_HAPPY][FEELING_FINAL], c->feel[CITIZEN_CONTENT][FEELING_FINAL],
             c->feel[CITIZEN_UNHAPPY][FEELING_FINAL], c->feel[CITIZEN_ANGRY][FEELING_FINAL],
             city_unhappy(c) ? 1 : 0, city_celebrating(c) ? 1 : 0, cma_is_city_under_agent(c, NULL) ? 1 : 0,
             cma_goal(c), server_goal(c));
    js(a, city_production_name_translation(c));
    sb_add(a, ",\"cost\":%d,\"production\":", city_production_build_shield_cost(c));
    production_json(a, &c->production);
    sb_add(a, ",\"queue\":[");
    worklist_iterate(&c->worklist, tgt) {
      production_json(a, &tgt);
      sb_add(a, ",");
    } worklist_iterate_end;
    close_obj(a, "],\"buildings\":[");
    improvement_iterate(pimp) {
      if (city_has_building(c, pimp)) {
        sb_add(a, "%d,", improvement_number(pimp));
      }
    } improvement_iterate_end;
    close_obj(a, "],\"spec\":[");
    specialist_type_iterate(sp) {
      sb_add(a, "%d,", c->specialists[sp]);
    } specialist_type_iterate_end;
    close_obj(a, "],\"worked\":[");
    city_tile_iterate(&(wld.map), city_map_radius_sq_get(c), city_tile(c), ptile) {
      if (tile_worked(ptile) == c) {
        int tx, ty;

        index_to_map_pos(&tx, &ty, tile_index(ptile));
        sb_add(a, "[%d,%d],", tx, ty);
      }
    } city_tile_iterate_end;
    close_obj(a, "],");
    sb_add(a, "\"radius\":%d,", city_map_radius_sq_get(c));
  }
  close_obj(a, "}");
}

static void sync_cities(void)
{
  struct sb out = SB_INIT, one = SB_INIT;
  int count = 0;
  struct player *me = client_player();

  sb_add(&out, "{\"t\":\"cities\",\"d\":[");
  players_iterate(pp) {
    city_list_iterate(pp->cities, c) {
      sb_clear(&one);
      city_json(&one, c, pp == me);
      if (tab_update(cities_tab, TAB_SIZE, c->id, fnv(sb_str(&one)))) {
        sb_add(&out, "%s,", sb_str(&one));
        count++;
      }
    } city_list_iterate_end;
  } players_iterate_end;
  if (count > 0) {
    close_obj(&out, "]}");
    emit(sb_str(&out));
  }
  sb_free(&out);
  sb_free(&one);
  send_gone(cities_tab, TAB_SIZE, "cities");
}

static void sync_players(void)
{
  struct sb out = SB_INIT, one = SB_INIT;
  int count = 0;
  struct player *me = client_player();

  sb_add(&out, "{\"t\":\"players\",\"d\":[");
  players_iterate(pp) {
    sb_clear(&one);
    sb_add(&one, "{\"id\":%d,\"nation\":%d,\"ai\":%d,\"alive\":%d,\"gov\":%d,\"score\":%d,\"embassy\":%d,\"cities\":%d,\"units\":%d,\"gold\":%d,",
             player_number(pp), nation_of_player(pp) != NULL && nation_of_player(pp) != NO_NATION_SELECTED ? nation_number(nation_of_player(pp)) : -1,
             is_ai(pp) ? 1 : 0, pp->is_alive ? 1 : 0,
             government_of_player(pp) != NULL ? government_number(government_of_player(pp)) : -1,
             player_get_expected_income(pp) * 0 + pp->score.game,
             me != NULL && player_has_embassy(me, pp) ? 1 : 0,
             city_list_size(pp->cities), unit_list_size(pp->units), pp->economic.gold);
    kv(&one, "name", player_name(pp));
    sb_add(&one, "\"barb\":%d,", pp->ai_common.barbarian_type);
    if (pp->rgb != NULL) {
      sb_add(&one, "\"rgb\":[%d,%d,%d],", pp->rgb->r, pp->rgb->g, pp->rgb->b);
    }
    if (pp->spaceship.state != SSHIP_NONE) {
      const struct player_spaceship *ship = &pp->spaceship;

      /* state (1 building, 2 on its way, 3 arrived), parts built, chance of success in %, flight in years */
      sb_add(&one, "\"ss\":[%d,%d,%d,%d,%d,%d],", ship->state, ship->structurals, ship->components,
             ship->modules, (int) (ship->success_rate * 100.0), (int) ship->travel_time);
      if (ship->state >= SSHIP_LAUNCHED) {
        kv(&one, "arrival", textyear(ship->launch_year + (int) ship->travel_time));
      }
    }
    if (me != NULL && pp != me) {
      struct player_diplstate *ds = player_diplstate_get(me, pp);

      sb_add(&one, "\"ds\":%d,\"contact\":%d,", ds->type, player_has_real_embassy(me, pp) || ds->contact_turns_left > 0 ? 1 : 0);
    }
    close_obj(&one, "}");
    if (tab_update(players_tab, 512, player_number(pp), fnv(sb_str(&one)))) {
      sb_add(&out, "%s,", sb_str(&one));
      count++;
    }
  } players_iterate_end;
  if (count > 0) {
    close_obj(&out, "]}");
    emit(sb_str(&out));
  }
  sb_free(&out);
  sb_free(&one);
}

static void sync_me(void)
{
  struct player *me = client_player();
  struct sb a = SB_INIT;
  uint32_t sig;

  sb_add(&a, "{\"t\":\"game\",\"turn\":%d,\"phase\":%d,\"done\":%d,", game.info.turn, game.info.phase,
           me != NULL && me->phase_done ? 1 : 0);
  kv(&a, "year", calendar_text());
  sb_add(&a, "\"state\":%d,\"over\":%d,", client_state(), client_state() == C_S_OVER ? 1 : 0);
  if (me != NULL) {
    sb_add(&a, "\"me\":%d,\"nation\":%d,\"gold\":%d,\"gov\":%d,\"target\":%d,\"revolution\":%d,\"tax\":%d,\"lux\":%d,\"sci\":%d,\"income\":%d,\"maxrate\":%d,",
             player_number(me), nation_of_player(me) != NULL && nation_of_player(me) != NO_NATION_SELECTED ? nation_number(nation_of_player(me)) : -1,
             me->economic.gold, government_of_player(me) != NULL ? government_number(government_of_player(me)) : -1,
             me->target_government != NULL ? government_number(me->target_government) : -1, me->revolution_finishes,
             me->economic.tax, me->economic.luxury, me->economic.science, player_get_expected_income(me),
             get_player_bonus(me, EFT_MAX_RATES));
  }
  close_obj(&a, "}");
  sig = fnv(sb_str(&a));
  if (sig != game_sig) {
    game_sig = sig;
    emit(sb_str(&a));
  }
  sb_clear(&a);
  if (me != NULL && client_state() >= C_S_RUNNING) {
    const struct research *r = research_get(me);
    int bulbs = 0;

    city_list_iterate(me->cities, pc) {
      bulbs += pc->surplus[O_SCIENCE];
    } city_list_iterate_end;
    sb_add(&a, "{\"t\":\"research\",\"cur\":%d,\"goal\":%d,\"bulbs\":%d,\"cost\":%d,\"perturn\":%d,\"steps\":%d,\"free\":%d,\"known\":[",
             r->researching, r->tech_goal, r->bulbs_researched,
             r->researching != A_UNSET ? research_total_bulbs_required(r, r->researching, FALSE) : 0,
             bulbs, r->tech_goal != A_UNSET ? research_goal_unknown_techs(r, r->tech_goal) : 0,
             r->free_bulbs);
    advance_index_iterate(A_FIRST, id) {
      if (research_invention_state(r, id) == TECH_KNOWN) {
        sb_add(&a, "%d,", id);
      }
    } advance_index_iterate_end;
    close_obj(&a, "],\"can\":[");
    advance_index_iterate(A_FIRST, id) {
      if (research_invention_state(r, id) == TECH_PREREQS_KNOWN) {
        sb_add(&a, "%d,", id);
      }
    } advance_index_iterate_end;
    close_obj(&a, "],\"govs\":[");
    governments_iterate(pgov) {
      if (can_change_to_government(me, pgov)) {
        sb_add(&a, "%d,", government_number(pgov));
      }
    } governments_iterate_end;
    close_obj(&a, "]}");
    sig = fnv(sb_str(&a));
    if (sig != research_sig) {
      research_sig = sig;
      emit(sb_str(&a));
    }
  }
  sb_free(&a);
  if (client_state() >= C_S_RUNNING) {
    struct unit *f = unit_list_size(get_units_in_focus()) > 0 ? unit_list_get(get_units_in_focus(), 0) : NULL;
    int id = f != NULL ? f->id : 0;

    if (id != last_focus) {
      last_focus = id;
      can_sig = 0;
      emitf("{\"t\":\"focus\",\"id\":%d}", id);
    }
    sync_can(f);
  }
}

static void can_add(struct sb *a, const char *id, const char *name)
{
  sb_add(a, "{\"id\":\"%s\",", id);
  if (name != NULL) {
    kv(a, "name", name);
  }
  close_obj(a, "},");
}

/* Terrain changes say what the tile is now and what it becomes, so the page can name the work */
static void can_terr(struct sb *a, const char *id, const struct terrain *from,
                     const struct terrain *to)
{
  sb_add(a, "{\"id\":\"%s\",", id);
  kv(a, "from", terrain_rule_name(from));
  if (to != NULL) {
    kv(a, "to", terrain_rule_name(to));
    kv(a, "toName", terrain_name_translation(to));
  }
  close_obj(a, "},");
}

static void sync_can(struct unit *u)
{
  struct sb a = SB_INIT;
  uint32_t sig;
  struct tile *t;
  const struct civ_map *m = &(wld.map);
  struct extra_type *e;
  struct player *me = client_player();

  if (u == NULL || unit_owner(u) != me || (t = unit_tile(u)) == NULL) {
    return;
  }
  sb_add(&a, "{\"t\":\"can\",\"id\":%d,\"turn\":%d,\"list\":[", u->id, game.info.turn);
  if (tile_city(t) == NULL && unit_can_do_action(u, ACTION_FOUND_CITY)
      && city_can_be_built_here(m, t, u, FALSE)) {
    can_add(&a, "found", NULL);
  }
  if (tile_city(t) != NULL && tile_city(t)->owner == me && unit_can_do_action(u, ACTION_JOIN_CITY)) {
    can_add(&a, "join", NULL);
  }
  e = next_extra_for_tile(t, EC_ROAD, me, u);
  if (e != NULL && can_unit_do_activity_targeted(m, u, ACTIVITY_GEN_ROAD, e)) {
    can_add(&a, "road", extra_name_translation(e));
  }
  e = next_extra_for_tile(t, EC_IRRIGATION, me, u);
  if (can_unit_do_activity_targeted(m, u, ACTIVITY_IRRIGATE, e)) {
    can_add(&a, "irrigate", e != NULL ? extra_name_translation(e) : NULL);
  }
  e = next_extra_for_tile(t, EC_MINE, me, u);
  if (can_unit_do_activity_targeted(m, u, ACTIVITY_MINE, e)) {
    can_add(&a, "mine", e != NULL ? extra_name_translation(e) : NULL);
  }
  e = next_extra_for_tile(t, EC_BASE, me, u);
  if (e != NULL && can_unit_do_activity_targeted(m, u, ACTIVITY_BASE, e)) {
    can_add(&a, "fortress", extra_name_translation(e));
  }
  e = prev_extra_in_tile(t, ERM_CLEAN, me, u);
  if (e != NULL && can_unit_do_activity_targeted(m, u, ACTIVITY_CLEAN, e)) {
    can_add(&a, "cleanup", extra_name_translation(e));
  }
  if (can_unit_do_activity(m, u, ACTIVITY_CULTIVATE)) {
    can_terr(&a, "cultivate", tile_terrain(t), tile_terrain(t)->cultivate_result);
  }
  if (can_unit_do_activity(m, u, ACTIVITY_PLANT)) {
    can_terr(&a, "plant", tile_terrain(t), tile_terrain(t)->plant_result);
  }
  if (can_unit_do_activity(m, u, ACTIVITY_TRANSFORM)) {
    can_terr(&a, "transform", tile_terrain(t), tile_terrain(t)->transform_result);
  }
  if (can_unit_do_autosettlers(u)) {
    can_add(&a, "auto", NULL);
  }
  if (can_unit_do_activity(m, u, ACTIVITY_EXPLORE)) {
    can_add(&a, "explore", NULL);
  }
  if (can_unit_do_activity(m, u, ACTIVITY_FORTIFYING)) {
    can_add(&a, "fortify", NULL);
  }
  if (can_unit_do_activity(m, u, ACTIVITY_SENTRY)) {
    can_add(&a, "sentry", NULL);
  }
  if (can_unit_do_activity(m, u, ACTIVITY_PILLAGE)) {
    can_add(&a, "pillage", NULL);
  }
  if (can_unit_change_homecity(m, u)) {
    can_add(&a, "homecity", NULL);
  }
  if (unit_upgrade_test(m, u, FALSE) == UU_OK) {
    can_add(&a, "upgrade", NULL);
  }
  if (city_list_size(me->cities) > 0 && tile_city(t) == NULL) {
    can_add(&a, "home", NULL);
  }
  close_obj(&a, "]}");
  sig = fnv(sb_str(&a));
  if (sig != can_sig) {
    can_sig = sig;
    emit(sb_str(&a));
  }
  sb_free(&a);
}

static void apply_setup(void)
{
  struct player *me = client_player();

  if (!setup.waiting || !client.conn.established || me == NULL || !game.client.ruleset_ready
      || client_state() != C_S_PREPARING) {
    return;
  }
  if (setup.load[0] != '\0') {
    send_chat_printf("/load %s", setup.load);
    send_chat("/start");
    setup.load[0] = '\0';
    setup.waiting = FALSE;
    return;
  }
  if (!setup.configured) {
    char *line = setup.commands, *next;

    setup.configured = TRUE;
    while (line != NULL && *line != '\0') {
      next = strchr(line, '\n');
      if (next != NULL) {
        *next++ = '\0';
      }
      if (*line != '\0') {
        send_chat(line);
      }
      line = next;
    }
    return;
  }
  /* Rulesets may reload after the settings, so pick the nation once they are ready again */
  {
    struct nation_type *pn = nation_by_number(setup.nation);
    const struct nation_leader_list *leaders;

    if (pn == NULL || !is_nation_playable(pn)) {
      nations_iterate(n) {
        if (is_nation_playable(n)) { pn = n; break; }
      } nations_iterate_end;
    }
    leaders = nation_leaders(pn);
    dsend_packet_nation_select_req(&client.conn, player_number(me), nation_number(pn), TRUE,
                                   nation_leader_name(nation_leader_list_get(leaders, 0)),
                                   style_number(style_of_nation(pn)));
    send_chat("/start");
    setup.waiting = FALSE;
  }
}

static uint32_t pickable_sig;

static void flush_state(void)
{
  generation++;
  if (generation == 0) {
    generation = 1;
  }
  apply_setup();
  if (game.client.ruleset_ready) {
    /* A ruleset switch (/rulesetdir) reloads between two polls, so the ready flag is never seen
     * dropping: compare which ruleset is loaded instead, or the page keeps the old unit table */
    char id[128];

    fc_snprintf(id, sizeof(id), "%s/%d/%d/%d", game.control.name, game.control.num_unit_types,
                game.control.num_impr_types, game.control.num_tech_types);
    if (!rules_sent || strcmp(id, rules_id) != 0) {
      rules_sent = TRUE;
      fc_strlcpy(rules_id, id, sizeof(rules_id));
      send_rules();
    }
  }
  if (!game.client.ruleset_ready) {
    rules_sent = FALSE;
  }
  sync_me();
  if (client_state() == C_S_PREPARING && game.client.ruleset_ready) {
    struct sb a = SB_INIT;
    uint32_t sig;

    sb_add(&a, "{\"t\":\"pickable\",\"ids\":[");
    nations_iterate(pn) {
      if (is_nation_playable(pn) && pn->client.is_pickable) {
        sb_add(&a, "%d,", nation_number(pn));
      }
    } nations_iterate_end;
    close_obj(&a, "]}");
    sig = fnv(sb_str(&a));
    if (sig != pickable_sig) {
      pickable_sig = sig;
      emit(sb_str(&a));
    }
    sb_free(&a);
  }
  if (client_state() >= C_S_RUNNING) {
    sync_tiles();
    sync_units();
    sync_cities();
    sync_players();
  }
}

/* What a tile gives to this player. A city decides most of it (size, buildings, celebration), so the
   city whose reach covers the tile answers; without any city only the government's cut is applied. */
static int tile_yield_for_me(struct tile *t, Output_type_id o)
{
  struct player *me = client_player();
  struct city *ref = NULL;
  int v;

  if (me != NULL) {
    city_list_iterate(me->cities, pc) {
      if (ref == NULL) {
        ref = pc;
      }
      if (sq_map_distance(city_tile(pc), t) <= city_map_radius_sq_get(pc)) {
        ref = pc;
        break;
      }
    } city_list_iterate_end;
  }
  if (ref != NULL) {
    return city_tile_output_now(ref, t, o);
  }
  if (me == NULL) {
    return city_tile_output(NULL, t, FALSE, o);
  }
  {
    /* No city yet. The government's cut is written against a city, so ask a city that would stand one tile
       away: it feels the government but has no buildings and no city-centre bonuses */
    struct tile *at = mapstep(&(wld.map), t, DIR8_SOUTH);
    struct city *vc;

    if (at == NULL) {
      at = mapstep(&(wld.map), t, DIR8_NORTH);
    }
    if (at == NULL) {
      at = t;
    }
    vc = create_city_virtual(me, at, "");
    v = city_tile_output(vc, t, FALSE, o);
    destroy_city_virtual(vc);
  }
  return v;
}

/* The ruleset's own text for the Civilopedia: the page asks for one entry at a time */
static void emit_help(const char *kind, int id)
{
  /* A unit with many actions has dozens of lines; 8 KB cut the ruleset's own text off mid-word */
  const size_t bufsz = 65536;
  char *buf = fc_malloc(bufsz);
  struct player *me = client_player();
  struct sb a = SB_INIT;
  const char *k = NULL;

  buf[0] = '\0';
  if (strcmp(kind, "unit") == 0) {
    struct unit_type *u = utype_by_number(id);

    k = "unit";
    if (u != NULL) {
      helptext_unit(buf, bufsz, me, "", u, FALSE);
    }
  } else if (strcmp(kind, "building") == 0) {
    struct impr_type *b = improvement_by_number(id);

    k = "building";
    if (b != NULL) {
      helptext_building(buf, bufsz, me, "", b);
    }
  } else if (strcmp(kind, "tech") == 0) {
    k = "tech";
    if (valid_advance_by_number(id) != NULL) {
      helptext_advance(buf, bufsz, me, "", id);
    }
  } else if (strcmp(kind, "gov") == 0) {
    struct government *g = government_by_number(id);

    k = "gov";
    if (g != NULL) {
      helptext_government(buf, bufsz, me, "", g);
    }
  } else if (strcmp(kind, "terrain") == 0) {
    struct terrain *pt = terrain_by_number(id);

    k = "terrain";
    if (pt != NULL) {
      helptext_terrain(buf, bufsz, me, "", pt);
    }
  }
  if (k == NULL) {
    free(buf);
    return;
  }
  sb_add(&a, "{\"t\":\"help\",\"kind\":\"%s\",\"id\":%d,\"text\":", k, id);
  js(&a, buf);
  sb_add(&a, "}");
  emit(sb_str(&a));
  sb_free(&a);
  free(buf);
}

/* ---------- Commands ---------- */

static struct tile *tile_at(const char *xs, const char *ys)
{
  return map_pos_to_tile(&(wld.map), atoi(xs), atoi(ys));
}

/* The turn the unit gets there, counting the current one as 1. The path finder counts a tile
 * reached with the last movement point as the start of the next turn, but the unit is there now. */
static int arrival_turn(const struct pf_parameter *param, const struct pf_position *pos)
{
  int turn = pos->turn;

  if (turn > 0 && param->move_rate > 0 && pos->moves_left % param->move_rate == 0) {
    turn--;
  }
  return turn + 1;
}

static void send_path(int req, struct unit *u, struct tile *ptile)
{
  struct pf_parameter param;
  struct pf_map *pfm;
  struct pf_path *path;
  struct sb a = SB_INIT;
  int tx, ty;

  index_to_map_pos(&tx, &ty, tile_index(ptile));
  sb_add(&a, "{\"t\":\"path\",\"req\":%d,\"uid\":%d,\"x\":%d,\"y\":%d,", req, u->id, tx, ty);
  pft_fill_unit_parameter(&param, &(wld.map), u);
  pfm = pf_map_new(&param);
  path = pf_map_path(pfm, ptile);
  if (path != NULL) {
    int i;

    sb_add(&a, "\"turns\":%d,\"path\":[", arrival_turn(&param, &path->positions[path->length - 1]));
    for (i = 1; i < path->length; i++) {
      int x, y;

      index_to_map_pos(&x, &y, tile_index(path->positions[i].tile));
      sb_add(&a, "[%d,%d,%d],", x, y, arrival_turn(&param, &path->positions[i]));
    }
    close_obj(&a, "]}");
    pf_path_destroy(path);
  } else {
    sb_add(&a, "\"path\":null}");
  }
  pf_map_destroy(pfm);
  emit(sb_str(&a));
  sb_free(&a);
}

static void send_city_options(int req, struct city *c)
{
  struct sb a = SB_INIT;

  sb_add(&a, "{\"t\":\"cityopts\",\"req\":%d,\"id\":%d,\"units\":[", req, c->id);
  unit_type_iterate(put) {
    if (can_city_build_unit_now(&(wld.map), c, put)) {
      sb_add(&a, "[%d,%d,%d],", utype_number(put), utype_build_shield_cost(c, NULL, put),
               city_turns_to_build(c, &(struct universal){.kind = VUT_UTYPE, .value = {.utype = put}}, TRUE));
    }
  } unit_type_iterate_end;
  close_obj(&a, "],\"buildings\":[");
  improvement_iterate(pimp) {
    if (can_city_build_improvement_now(c, pimp)) {
      sb_add(&a, "[%d,%d,%d],", improvement_number(pimp), impr_build_shield_cost(c, pimp),
               city_turns_to_build(c, &(struct universal){.kind = VUT_IMPROVEMENT, .value = {.building = pimp}}, TRUE));
    }
  } improvement_iterate_end;
  close_obj(&a, "],\"tiles\":[");
  city_tile_iterate(&(wld.map), city_map_radius_sq_get(c), city_tile(c), ptile) {
    int x, y;

    index_to_map_pos(&x, &y, tile_index(ptile));
    sb_add(&a, "[%d,%d,%d,%d,%d,%d],", x, y, city_tile_output_now(c, ptile, O_FOOD), city_tile_output_now(c, ptile, O_SHIELD),
             city_tile_output_now(c, ptile, O_TRADE), tile_worked(ptile) == c ? 1 : 0);
  } city_tile_iterate_end;
  close_obj(&a, "]}");
  emit(sb_str(&a));
  sb_free(&a);
}

static struct universal target_of(const char *is_unit, const char *id)
{
  struct universal u;

  if (atoi(is_unit)) {
    u.kind = VUT_UTYPE;
    u.value.utype = utype_by_number(atoi(id));
  } else {
    u.kind = VUT_IMPROVEMENT;
    u.value.building = improvement_by_number(atoi(id));
  }
  return u;
}

/* The current action decision, for the stub dialog callbacks */
static int act_actor, act_city, act_unit, act_tile, act_extra;

/* Ends an action choice the player walked away from. The client lets only one unit choose at a
   time, so a choice left open silently blocks every later attack. */
static void drop_action_choice(void)
{
  int id = act_actor;

  act_actor = 0;
  action_selection_no_longer_in_progress(id);
  if (id != 0 && game_unit_by_number(id) != NULL) {
    action_decision_clear_want(id);
  }
}

static void run_order(struct unit *u, const char *what)
{
  if (strcmp(what, "fortify") == 0) {
    request_unit_fortify(u);
  } else if (strcmp(what, "sentry") == 0) {
    request_unit_sentry(u);
  } else if (strcmp(what, "wake") == 0) {
    request_unit_wakeup(u);
    request_new_unit_activity(u, ACTIVITY_IDLE);
  } else if (strcmp(what, "explore") == 0) {
    request_unit_ssa_set(u, SSA_AUTOEXPLORE);
  } else if (strcmp(what, "auto") == 0) {
    request_unit_autosettlers(u);
  } else if (strcmp(what, "found") == 0) {
    request_unit_build_city(u);
  } else if (strcmp(what, "road") == 0 || strcmp(what, "rail") == 0) {
    struct extra_type *e = next_extra_for_tile(unit_tile(u), EC_ROAD, unit_owner(u), u);

    if (e != NULL) {
      request_new_unit_activity_targeted(u, ACTIVITY_GEN_ROAD, e);
    }
  } else if (strcmp(what, "irrigate") == 0) {
    struct extra_type *e = next_extra_for_tile(unit_tile(u), EC_IRRIGATION, unit_owner(u), u);

    request_new_unit_activity_targeted(u, ACTIVITY_IRRIGATE, e);
  } else if (strcmp(what, "mine") == 0) {
    struct extra_type *e = next_extra_for_tile(unit_tile(u), EC_MINE, unit_owner(u), u);

    request_new_unit_activity_targeted(u, ACTIVITY_MINE, e);
  } else if (strcmp(what, "fortress") == 0) {
    struct extra_type *e = next_extra_for_tile(unit_tile(u), EC_BASE, unit_owner(u), u);

    if (e != NULL) {
      request_new_unit_activity_targeted(u, ACTIVITY_BASE, e);
    }
  } else if (strcmp(what, "cleanup") == 0) {
    struct extra_type *e = prev_extra_in_tile(unit_tile(u), ERM_CLEAN, unit_owner(u), u);

    if (e != NULL) {
      request_new_unit_activity_targeted(u, ACTIVITY_CLEAN, e);
    }
  } else if (strcmp(what, "home") == 0) {
    request_unit_return(u);
  } else if (strcmp(what, "homecity") == 0) {
    request_unit_change_homecity(u);
  } else if (strcmp(what, "upgrade") == 0) {
    request_unit_upgrade(u);
  } else if (strcmp(what, "disband") == 0) {
    request_unit_disband(u);
  } else if (strcmp(what, "pillage") == 0) {
    request_unit_pillage(u);
  } else if (strcmp(what, "skip") == 0) {
    u->done_moving = TRUE;
  } else if (strcmp(what, "cultivate") == 0) {
    request_new_unit_activity(u, ACTIVITY_CULTIVATE);
  } else if (strcmp(what, "plant") == 0) {
    request_new_unit_activity(u, ACTIVITY_PLANT);
  } else if (strcmp(what, "transform") == 0) {
    request_new_unit_activity(u, ACTIVITY_TRANSFORM);
  } else if (strcmp(what, "join") == 0) {
    if (tile_city(unit_tile(u)) != NULL) {
      request_do_action(ACTION_JOIN_CITY, u->id, tile_city(unit_tile(u))->id, 0, "");
    }
  } else if (strcmp(what, "wait") == 0) {
    struct unit_list *l = unit_list_new();

    unit_list_append(l, u);
    request_units_wait(l);
    unit_list_destroy(l);
  }
}

static void restart_server(void)
{
  if (client.conn.established) {
    disconnect_from_server(TRUE);
  }
  client_kill_server(TRUE);
  rules_sent = FALSE;
  client_start_server();
}

/* Lists saved games, newest first as the page sorts them, and keeps a handful of autosaves */
static int save_cmp(const void *pa, const void *pb)
{
  const struct { char name[256]; long at; } *a = pa, *b = pb;

  return a->at < b->at ? 1 : a->at > b->at ? -1 : 0;
}

static void send_saves(void)
{
  struct { char name[256]; long at; } *list = NULL;
  int count = 0, cap = 0, autos = 0, i;
  char dirpath[400];
  DIR *dir;
  struct dirent *de;
  struct sb a = SB_INIT;

  fc_snprintf(dirpath, sizeof(dirpath), "%s/.freeciv/saves", getenv("HOME"));
  dir = opendir(dirpath);
  while (dir != NULL && (de = readdir(dir)) != NULL) {
    char path[700];
    struct stat st;

    if (de->d_name[0] == '.' || strstr(de->d_name, ".sav") == NULL) {
      continue;
    }
    fc_snprintf(path, sizeof(path), "%s/%s", dirpath, de->d_name);
    if (stat(path, &st) != 0) {
      continue;
    }
    if (count == cap) {
      cap = cap ? cap * 2 : 16;
      list = fc_realloc(list, cap * sizeof(*list));
    }
    fc_strlcpy(list[count].name, de->d_name, sizeof(list[count].name));
    list[count].at = st.st_mtime;
    count++;
  }
  if (dir != NULL) {
    closedir(dir);
  }
  if (count > 0) {
    qsort(list, count, sizeof(*list), save_cmp);
  }
  sb_add(&a, "{\"t\":\"saves\",\"d\":[");
  for (i = 0; i < count; i++) {
    if (strstr(list[i].name, "-auto") != NULL && ++autos > 5) {
      char path[700];

      fc_snprintf(path, sizeof(path), "%s/%s", dirpath, list[i].name);
      unlink(path);
      continue;
    }
    sb_add(&a, "{");
    kv(&a, "name", list[i].name);
    sb_add(&a, "\"at\":%ld},", list[i].at);
  }
  close_obj(&a, "]}");
  emit(sb_str(&a));
  sb_free(&a);
  free(list);
}

static void run_command(char *line)
{
  char *f[12];
  int n = 0;
  char *p = line;
  const char *c;

  while (n < 12) {
    f[n++] = p;
    p = strchr(p, '\t');
    if (p == NULL) {
      break;
    }
    *p++ = '\0';
  }
  c = f[0];
#define U(i) game_unit_by_number(atoi(f[i]))
#define CITY(i) game_city_by_number(atoi(f[i]))

  if (strcmp(c, "server") == 0) {
    if (!client.conn.used) {
      reset_sync();
      rules_sent = FALSE;
      client_start_server();
    }
  } else if (strcmp(c, "newgame") == 0 && n >= 3) {
    act_actor = 0;
    /* Before the first connection there is no game yet, and looking a unit up in it crashes */
    if (client_state() >= C_S_PREPARING) {
      action_selection_no_longer_in_progress(IDENTITY_NUMBER_ZERO);
    }
    /* f[1]: nation, f[2]: server commands separated by | */
    char *s;

    setup.waiting = TRUE;
    setup.configured = FALSE;
    setup.load[0] = '\0';
    setup.nation = atoi(f[1]);
    fc_strlcpy(setup.commands, f[2], sizeof(setup.commands));
    for (s = setup.commands; *s != '\0'; s++) {
      if (*s == '|') {
        *s = '\n';
      }
    }
    if (client.conn.used && !client.conn.established) {
      /* The first server is still letting us in: it takes this request once it has, restarting it now loses the connection */
    } else if (client_state() != C_S_PREPARING || !client.conn.established) {
      /* The connection is up once this returns, the server's answer comes through the main loop */
      restart_server();
      if (!client.conn.used) {
        emitf("{\"t\":\"error\",\"what\":\"server\"}");
      }
    }
    reset_sync();
  } else if (strcmp(c, "load") == 0 && n >= 2) {
    act_actor = 0;
    /* Before the first connection there is no game yet, and looking a unit up in it crashes */
    if (client_state() >= C_S_PREPARING) {
      action_selection_no_longer_in_progress(IDENTITY_NUMBER_ZERO);
    }
    setup.waiting = TRUE;
    setup.configured = FALSE;
    /* Relative paths resolve against the process's working directory */
    fc_snprintf(setup.load, sizeof(setup.load), "%s/.freeciv/saves/%s", getenv("HOME"), f[1]);
    if (client.conn.used && !client.conn.established) {
      /* As above: the server that is starting will load the game */
    } else if (client_state() != C_S_PREPARING || !client.conn.established) {
      restart_server();
      if (!client.conn.used) {
        setup.waiting = FALSE;
        emitf("{\"t\":\"error\",\"what\":\"server\"}");
      }
    }
    reset_sync();
  } else if (strcmp(c, "tile") == 0 && n >= 3) {
    struct tile *t = tile_at(f[1], f[2]);

    if (t != NULL) {
      emitf("{\"t\":\"tilef\",\"x\":%d,\"y\":%d,\"now\":[%d,%d,%d],\"base\":[%d,%d,%d]}", atoi(f[1]), atoi(f[2]),
            tile_yield_for_me(t, O_FOOD), tile_yield_for_me(t, O_SHIELD), tile_yield_for_me(t, O_TRADE),
            city_tile_output(NULL, t, FALSE, O_FOOD), city_tile_output(NULL, t, FALSE, O_SHIELD),
            city_tile_output(NULL, t, FALSE, O_TRADE));
    }
  } else if (strcmp(c, "help") == 0 && n >= 3) {
    emit_help(f[1], atoi(f[2]));
  } else if (strcmp(c, "save") == 0) {
    send_save_game(n >= 2 && *f[1] != '\0' ? f[1] : NULL);
  } else if (strcmp(c, "saves") == 0) {
    send_saves();
  } else if (strcmp(c, "delsave") == 0 && n >= 2) {
    char path[512];

    if (strchr(f[1], '/') == NULL) {
      fc_snprintf(path, sizeof(path), "%s/.freeciv/saves/%s", getenv("HOME"), f[1]);
      unlink(path);
    }
    send_saves();
  } else if (strcmp(c, "chat") == 0 && n >= 2) {
    send_chat(f[1]);
  } else if (strcmp(c, "endturn") == 0) {
    key_end_turn();
  } else if (strcmp(c, "focus") == 0 && n >= 2) {
    struct unit *u = U(1);

    unit_focus_set(u);
  } else if (strcmp(c, "path") == 0 && n >= 5) {
    struct unit *u = U(2);
    struct tile *t = tile_at(f[3], f[4]);

    if (u != NULL && t != NULL) {
      send_path(atoi(f[1]), u, t);
    }
  } else if (strcmp(c, "goto") == 0 && n >= 4) {
    struct unit *u = U(1);
    struct tile *t = tile_at(f[2], f[3]);

    if (u != NULL && t != NULL) {
      drop_action_choice();
      send_goto_tile(u, t);
    }
  } else if (strcmp(c, "move") == 0 && n >= 3) {
    struct unit *u = U(1);

    if (u != NULL) {
      drop_action_choice();
      request_move_unit_direction(u, atoi(f[2]));
    }
  } else if (strcmp(c, "pillagedo") == 0 && n >= 3) {
    struct unit *u = game_unit_by_number(atoi(f[1]));
    struct extra_type *e = extra_by_number(atoi(f[2]));

    if (u != NULL && e != NULL) {
      request_new_unit_activity_targeted(u, ACTIVITY_PILLAGE, e);
    }
  } else if (strcmp(c, "order") == 0 && n >= 3) {
    struct unit *u = U(1);

    if (u != NULL) {
      run_order(u, f[2]);
    }
  } else if (strcmp(c, "cityname") == 0 && n >= 3) {
    struct unit *u = U(1);

    if (u != NULL) {
      finish_city(unit_tile(u), f[2]);
    }
  } else if (strcmp(c, "citynamecancel") == 0 && n >= 2) {
    struct unit *u = U(1);

    if (u != NULL) {
      cancel_city(unit_tile(u));
    }
  } else if (strcmp(c, "doaction") == 0 && n >= 5) {
    /* action, actor, target, sub */
    act_actor = 0;
    request_do_action(atoi(f[1]), atoi(f[2]), atoi(f[3]), atoi(f[4]), "");
    action_selection_no_longer_in_progress(atoi(f[2]));
    action_decision_clear_want(atoi(f[2]));
    action_selection_next_in_focus(atoi(f[2]));
  } else if (strcmp(c, "cancelaction") == 0 && n >= 2) {
    act_actor = 0;
    action_selection_no_longer_in_progress(atoi(f[1]));
    action_decision_clear_want(atoi(f[1]));
    action_selection_next_in_focus(atoi(f[1]));
  } else if (strcmp(c, "cityopts") == 0 && n >= 3) {
    struct city *pc = CITY(2);

    if (pc != NULL) {
      send_city_options(atoi(f[1]), pc);
    }
  } else if (strcmp(c, "production") == 0 && n >= 4) {
    struct city *pc = CITY(1);

    if (pc != NULL) {
      struct universal tgt = target_of(f[2], f[3]);

      city_change_production(pc, &tgt);
    }
  } else if (strcmp(c, "worklist") == 0 && n >= 2) {
    /* city, then pairs of unit flag and id, as one space-separated field */
    struct city *pc = CITY(1);

    if (pc != NULL) {
      struct worklist wl;
      char *tok, *save = NULL;

      worklist_init(&wl);
      for (tok = n > 2 ? strtok_r(f[2], " ", &save) : NULL; tok != NULL; tok = strtok_r(NULL, " ", &save)) {
        char *id = strtok_r(NULL, " ", &save);

        if (id != NULL) {
          struct universal tgt = target_of(tok, id);

          worklist_append(&wl, &tgt);
        }
      }
      city_set_worklist(pc, &wl);
    }
  } else if (strcmp(c, "buy") == 0 && n >= 2) {
    struct city *pc = CITY(1);

    if (pc != NULL) {
      city_buy_production(pc);
    }
  } else if (strcmp(c, "worker") == 0 && n >= 4) {
    struct city *pc = CITY(1);
    struct tile *t = tile_at(f[2], f[3]);

    int cx, cy;

    if (pc != NULL && t != NULL && city_base_to_city_map(&cx, &cy, pc, t)) {
      city_toggle_worker(pc, cx, cy);
    }
  } else if (strcmp(c, "specialist") == 0 && n >= 4) {
    struct city *pc = CITY(1);

    if (pc != NULL) {
      city_change_specialist(pc, atoi(f[2]), atoi(f[3]));
    }
  } else if (strcmp(c, "sell") == 0 && n >= 3) {
    struct city *pc = CITY(1);

    if (pc != NULL) {
      city_sell_improvement(pc, atoi(f[2]));
    }
  } else if (strcmp(c, "research") == 0 && n >= 2) {
    dsend_packet_player_research(&client.conn, atoi(f[1]));
  } else if (strcmp(c, "goal") == 0 && n >= 2) {
    dsend_packet_player_tech_goal(&client.conn, atoi(f[1]));
  } else if (strcmp(c, "rates") == 0 && n >= 4) {
    dsend_packet_player_rates(&client.conn, atoi(f[1]), atoi(f[2]), atoi(f[3]));
  } else if (strcmp(c, "gov") == 0 && n >= 2) {
    set_government_choice(government_by_number(atoi(f[1])));
  } else if (strcmp(c, "cma") == 0 && n >= 3) {
    struct city *pc = CITY(1);

    if (pc != NULL) {
      if (strcmp(f[2], "off") == 0) {
        cma_release_city(pc);
        send_city_goal(pc, "");
      } else {
        send_city_goal(pc, f[2]);
        cma_apply(pc, f[2]);
      }
    }
  } else if (strcmp(c, "cmagrow") == 0) {
    /* Each turn a city that had to give up growing tries for it again */
    if (client_has_player()) {
      city_list_iterate(client_player()->cities, pc) {
        struct cm_parameter p;

        if (cma_is_city_under_agent(pc, &p) && p.minimal_surplus[O_FOOD] < 1) {
          cma_apply(pc, cma_goal(pc));
        }
      } city_list_iterate_end;
    }
  } else if (strcmp(c, "meet") == 0 && n >= 2) {
    dsend_packet_diplomacy_init_meeting_req(&client.conn, atoi(f[1]));
  } else if (strcmp(c, "meetcancel") == 0 && n >= 2) {
    dsend_packet_diplomacy_cancel_meeting_req(&client.conn, atoi(f[1]));
  } else if (strcmp(c, "clause") == 0 && n >= 5) {
    /* partner, giver, type, value */
    dsend_packet_diplomacy_create_clause_req(&client.conn, atoi(f[1]), atoi(f[2]), atoi(f[3]), atoi(f[4]));
  } else if (strcmp(c, "unclause") == 0 && n >= 5) {
    dsend_packet_diplomacy_remove_clause_req(&client.conn, atoi(f[1]), atoi(f[2]), atoi(f[3]), atoi(f[4]));
  } else if (strcmp(c, "accept") == 0 && n >= 2) {
    dsend_packet_diplomacy_accept_treaty_req(&client.conn, atoi(f[1]));
  } else if (strcmp(c, "cancelpact") == 0 && n >= 3) {
    dsend_packet_diplomacy_cancel_pact(&client.conn, atoi(f[1]), atoi(f[2]));
  } else if (strcmp(c, "actionlist") == 0) {
    key_unit_action_select_tgt();
  } else if (strcmp(c, "launch") == 0) {
    send_packet_spaceship_launch(&client.conn);
  } else {
    log_error("bridge: unknown command %s", c);
  }
#undef U
#undef CITY
  dirty = TRUE;
}

/* ---------- Dialog hooks ---------- */

void bridge_page(int page)
{
  current_page = page;
  emitf("{\"t\":\"page\",\"page\":%d}", page);
  dirty = TRUE;
}

void bridge_message(const char *text)
{
  struct sb a = SB_INIT;

  sb_add(&a, "{\"t\":\"msg\",\"text\":");
  js(&a, text);
  sb_add(&a, "}");
  emit(sb_str(&a));
  sb_free(&a);
}

void bridge_notify(const char *headline, const char *lines)
{
  struct sb a = SB_INIT;

  sb_add(&a, "{\"t\":\"notify\",");
  kv(&a, "head", headline);
  kv(&a, "text", lines);
  close_obj(&a, "}");
  emit(sb_str(&a));
  sb_free(&a);
}

void bridge_city_name(struct unit *punit, const char *suggestion)
{
  struct sb a = SB_INIT;

  sb_add(&a, "{\"t\":\"cityname\",\"uid\":%d,", punit->id);
  kv(&a, "name", suggestion);
  close_obj(&a, "}");
  emit(sb_str(&a));
  sb_free(&a);
}

void bridge_actions(struct unit *actor, struct city *tcity, struct unit *tunit,
                    struct tile *ttile, struct extra_type *textra,
                    const struct act_prob *probs)
{
  struct sb a = SB_INIT;

  act_actor = actor->id;
  act_city = tcity != NULL ? tcity->id : 0;
  act_unit = tunit != NULL ? tunit->id : 0;
  act_tile = ttile != NULL ? tile_index(ttile) : -1;
  act_extra = textra != NULL ? extra_number(textra) : -1;
  sb_add(&a, "{\"t\":\"actions\",\"actor\":%d,\"city\":%d,\"unit\":%d,\"tile\":%d,\"extra\":%d,\"list\":[",
           act_actor, act_city, act_unit, act_tile, act_extra);
  action_iterate(act) {
    const struct action *paction = action_by_number(act);
    int target = -1;

    if (!action_prob_possible(probs[act])) {
      continue;
    }
    /* These need a building or a tech picked from a list the interface does not have yet */
    if (action_id_get_sub_target_kind(act) == ASTK_BUILDING || action_id_get_sub_target_kind(act) == ASTK_TECH) {
      continue;
    }
    switch (action_id_get_target_kind(act)) {
    case ATK_CITY: target = act_city; break;
    case ATK_UNIT: target = act_unit; break;
    case ATK_UNITS: case ATK_TILE: case ATK_EXTRAS: target = act_tile; break;
    case ATK_SELF: target = actor->id; break;
    default: break;
    }
    sb_add(&a, "{\"id\":%d,\"target\":%d,\"sub\":%d,", act, target,
             action_id_get_sub_target_kind(act) == ASTK_EXTRA || action_id_get_sub_target_kind(act) == ASTK_EXTRA_NOT_THERE ? act_extra : 0);
    kv(&a, "name", action_name_translation(paction));
    kv(&a, "prob", action_prob_explain(probs[act]));
    close_obj(&a, "},");
  } action_iterate_end;
  close_obj(&a, "]}");
  emit(sb_str(&a));
  sb_free(&a);
}

void bridge_actions_closed(void)
{
  act_actor = 0;
  emit("{\"t\":\"actionsclosed\"}");
}

int bridge_action_field(int which)
{
  switch (which) {
  case 0: return act_actor;
  case 1: return act_city;
  case 2: return act_unit;
  case 3: return act_tile;
  default: return act_extra;
  }
}

void bridge_tech_gained(int tech)
{
  emitf("{\"t\":\"techgained\",\"id\":%d}", tech);
}

/* A fight. Called before the client applies it, so the units still hold their earlier hit points */
static void combat_side(struct sb *a, const char *key, const struct unit *u, int hp_after)
{
  int x, y;

  index_to_map_pos(&x, &y, tile_index(unit_tile(u)));
  sb_add(a, "\"%s\":{\"id\":%d,\"type\":%d,\"o\":%d,\"x\":%d,\"y\":%d,\"hp0\":%d,\"hp\":%d},",
         key, u->id, utype_number(unit_type_get(u)), player_number(unit_owner(u)),
         x, y, u->hp, hp_after);
}

void bridge_combat(int attacker, int defender, int attacker_hp, int defender_hp,
                   bool attacker_vet, bool defender_vet)
{
  struct unit *ua = game_unit_by_number(attacker), *ud = game_unit_by_number(defender);
  struct sb a = SB_INIT;

  if (ua == NULL || ud == NULL) {
    return;
  }
  sb_add(&a, "{\"t\":\"combat\",");
  combat_side(&a, "a", ua, attacker_hp);
  combat_side(&a, "d", ud, defender_hp);
  sb_add(&a, "\"avet\":%d,\"dvet\":%d}", attacker_vet ? 1 : 0, defender_vet ? 1 : 0);
  emit(sb_str(&a));
  sb_free(&a);
}

/* Several things could be pillaged here: the player picks one */
void bridge_pillage(struct unit *punit, bv_extras may_pillage)
{
  struct sb a = SB_INIT;
  bool first = TRUE;

  sb_add(&a, "{\"t\":\"pillage\",\"uid\":%d,\"list\":[", punit->id);
  extra_type_iterate(e) {
    if (BV_ISSET(may_pillage, extra_index(e))) {
      sb_add(&a, "%s{\"id\":%d,", first ? "" : ",", extra_number(e));
      kv(&a, "name", extra_name_translation(e));
      close_obj(&a, "}");
      first = FALSE;
    }
  } extra_type_iterate_end;
  sb_add(&a, "]}");
  emit(sb_str(&a));
  sb_free(&a);
}

/* Journal: every game event as it arrives */
void bridge_event(const char *text, struct tile *ptile, int event, int turn, int conn_id)
{
  struct sb a = SB_INIT;
  int x = -1, y = -1;

  if (conn_id != -1) {
    return; /* Chat lines */
  }
  if (ptile != NULL) {
    index_to_map_pos(&x, &y, tile_index(ptile));
  }
  sb_add(&a, "{\"t\":\"event\",\"turn\":%d,\"x\":%d,\"y\":%d,", turn, x, y);
  kv(&a, "ev", event_type_is_valid(event) ? event_type_name(event) : "");
  kv(&a, "text", text);
  close_obj(&a, "}");
  emit(sb_str(&a));
  sb_free(&a);
}

/* Diplomacy: the treaty as it stands now, plus what could be added to it */
void bridge_treaty(struct Treaty *pt, struct player *they)
{
  struct player *me = client_player();
  const struct research *rme = research_get(me), *rthey = research_get(they);
  struct sb a = SB_INIT;
  bool theirs_known = player_has_embassy(me, they);

  sb_add(&a, "{\"t\":\"treaty\",\"pid\":%d,\"open\":1,\"okMe\":%d,\"okThey\":%d,\"gold\":%d,\"clauses\":[",
         player_number(they), (pt->plr0 == me ? pt->accept0 : pt->accept1) ? 1 : 0,
         (pt->plr0 == me ? pt->accept1 : pt->accept0) ? 1 : 0, theirs_known ? they->economic.gold : -1);
  clause_list_iterate(pt->clauses, pc) {
    char text[256];

    client_diplomacy_clause_string(text, sizeof(text), pc);
    sb_add(&a, "{\"from\":%d,\"type\":%d,\"value\":%d,", player_number(pc->from), pc->type, pc->value);
    kv(&a, "text", text);
    close_obj(&a, "},");
  } clause_list_iterate_end;
  close_obj(&a, "],\"myTechs\":[");
  advance_index_iterate(A_FIRST, id) {
    if (research_invention_state(rme, id) == TECH_KNOWN
        && (!theirs_known || research_invention_state(rthey, id) != TECH_KNOWN)) {
      sb_add(&a, "%d,", id);
    }
  } advance_index_iterate_end;
  close_obj(&a, "],\"theirTechs\":[");
  if (theirs_known) {
    advance_index_iterate(A_FIRST, id) {
      if (research_invention_state(rthey, id) == TECH_KNOWN
          && research_invention_state(rme, id) != TECH_KNOWN) {
        sb_add(&a, "%d,", id);
      }
    } advance_index_iterate_end;
  }
  close_obj(&a, "]}");
  emit(sb_str(&a));
  sb_free(&a);
}

/* The final scores the server sends when a game is over: one line per player */
void bridge_endgame(int player, int score, bool winner)
{
  emitf("{\"t\":\"endgame\",\"id\":%d,\"score\":%d,\"winner\":%d}", player, score, winner ? 1 : 0);
}

void bridge_treaty_closed(struct player *they)
{
  emitf("{\"t\":\"treatyclosed\",\"pid\":%d}", player_number(they));
}

void bridge_mark_dirty(void)
{
  dirty = TRUE;
}

void bridge_set_net(int sock)
{
  net_fd = sock;
}

void bridge_add_idle(void (callback)(void *), void *data)
{
  struct idle *i = fc_malloc(sizeof(*i));

  i->cb = callback;
  i->data = data;
  i->next = NULL;
  if (idle_tail != NULL) {
    idle_tail->next = i;
  } else {
    idle_head = i;
  }
  idle_tail = i;
}

/* ---------- Main loop ---------- */

static long long now_ms(void)
{
  struct timespec ts;

  clock_gettime(CLOCK_MONOTONIC, &ts);
  return ts.tv_sec * 1000LL + ts.tv_nsec / 1000000;
}

void bridge_main_loop(void)
{
  long long next_timer = 0, last_flush = 0;

  emit("{\"t\":\"ready\"}");
  for (;;) {
    fd_set rd;
    struct timeval tv;
    int maxfd = wake_pipe[0];
    long long now = now_ms(), wait = next_timer - now;

    if (idle_head != NULL) {
      wait = 0;
    } else if (dirty) {
      long long left = last_flush + FLUSH_MS - now;

      if (left < wait) {
        wait = left;
      }
    }
    if (wait < 0) {
      wait = 0;
    }
    tv.tv_sec = wait / 1000;
    tv.tv_usec = (wait % 1000) * 1000;
    FD_ZERO(&rd);
    FD_SET(wake_pipe[0], &rd);
    if (net_fd >= 0) {
      FD_SET(net_fd, &rd);
      if (net_fd > maxfd) {
        maxfd = net_fd;
      }
    }
    if (select(maxfd + 1, &rd, NULL, NULL, &tv) > 0) {
      if (net_fd >= 0 && FD_ISSET(net_fd, &rd)) {
        input_from_server(net_fd);
        dirty = TRUE;
      }
      if (FD_ISSET(wake_pipe[0], &rd)) {
        char buf[64];

        (void) !read(wake_pipe[0], buf, sizeof(buf));
      }
    }
    for (;;) {
      struct cmd *cm;

      pthread_mutex_lock(&cmd_lock);
      cm = cmd_head;
      if (cm != NULL) {
        cmd_head = cm->next;
        if (cmd_head == NULL) {
          cmd_tail = NULL;
        }
      }
      pthread_mutex_unlock(&cmd_lock);
      if (cm == NULL) {
        break;
      }
      LOGI("cmd: %s", cm->line);
      run_command(cm->line);
      free(cm->line);
      free(cm);
    }
    while (idle_head != NULL) {
      struct idle *i = idle_head;

      idle_head = i->next;
      if (idle_head == NULL) {
        idle_tail = NULL;
      }
      i->cb(i->data);
      free(i);
      dirty = TRUE;
    }
    now = now_ms();
    if (now >= next_timer) {
      next_timer = now + (long long) (real_timer_callback() * 1000);
    }
    if (dirty && now - last_flush >= FLUSH_MS) {
      dirty = FALSE;
      last_flush = now;
      flush_state();
    }
  }
}

/* ---------- Entry points ---------- */

/* Queues one command line from the interface; any thread may call it */
static void queue_command(const char *line, size_t len)
{
  struct cmd *cm = fc_malloc(sizeof(*cm));
  char one = 1;

  cm->line = fc_malloc(len + 1);
  memcpy(cm->line, line, len);
  cm->line[len] = '\0';
  cm->next = NULL;
  pthread_mutex_lock(&cmd_lock);
  if (cmd_tail != NULL) {
    cmd_tail->next = cm;
  } else {
    cmd_head = cm;
  }
  cmd_tail = cm;
  pthread_mutex_unlock(&cmd_lock);
  if (wake_pipe[1] >= 0) {
    (void) !write(wake_pipe[1], &one, 1);
  }
}

/* Runs the client on the calling thread until the app ends */
static void run_client(const char *log)
{
  char *argv[4];

  if (pipe(wake_pipe) != 0) {
    return;
  }
  argv[0] = "freeciv";
  argv[1] = "--log";
  argv[2] = (char *) log;
  argv[3] = NULL;
  setup_gui_funcs();
  client_main(3, argv, FALSE);
}

#ifdef __ANDROID__
JNIEXPORT void JNICALL Java_org_freeciv_android_Native_run(JNIEnv *env, jclass cls, jstring logfile)
{
  const char *log = (*env)->GetStringUTFChars(env, logfile, NULL);

  jenv = env;
  jcls = (*env)->NewGlobalRef(env, cls);
  jevent = (*env)->GetStaticMethodID(env, cls, "onEvent", "([B)V");
  run_client(log);
}

JNIEXPORT void JNICALL Java_org_freeciv_android_Native_send(JNIEnv *env, jclass cls, jbyteArray line)
{
  jsize len = (*env)->GetArrayLength(env, line);
  char *buf = fc_malloc(len + 1);

  (*env)->GetByteArrayRegion(env, line, 0, len, (jbyte *) buf);
  queue_command(buf, len);
  free(buf);
}
#else
void fcbridge_run(const char *logfile, void (*sink)(const char *json, size_t len))
{
  event_sink = sink;
  run_client(logfile);
}

void fcbridge_send(const char *line, size_t len)
{
  queue_command(line, len);
}
#endif
