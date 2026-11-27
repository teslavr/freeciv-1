/* Link between the stub Freeciv client and the phone interface in the WebView. */
#ifndef FC__BRIDGE_H
#define FC__BRIDGE_H

#include "actions.h"
#include "diptreaty.h"
#include "fc_types.h"
#include "unit.h"

void bridge_main_loop(void);
void bridge_set_net(int sock);
void bridge_add_idle(void (callback)(void *), void *data);
void bridge_mark_dirty(void);
void bridge_page(int page);
void bridge_message(const char *text);
void bridge_notify(const char *headline, const char *lines);
void bridge_city_name(struct unit *punit, const char *suggestion);
void bridge_actions(struct unit *actor, struct city *tcity, struct unit *tunit,
                    struct tile *ttile, struct extra_type *textra,
                    const struct act_prob *probs);
void bridge_actions_closed(void);
int bridge_action_field(int which);
void bridge_tech_gained(int tech);
void bridge_combat(int attacker, int defender, int attacker_hp, int defender_hp,
                   bool attacker_vet, bool defender_vet);
void bridge_pillage(struct unit *punit, bv_extras may_pillage);
void bridge_treaty(struct Treaty *pt, struct player *they);
void bridge_treaty_closed(struct player *they);
void bridge_endgame(int player, int score, bool winner);

#ifndef __ANDROID__
/* Entry points for the app on iOS and the desktop test host (Android uses JNI) */
void fcbridge_run(const char *logfile, void (*sink)(const char *json, size_t len));
void fcbridge_send(const char *line, size_t len);
#endif

#endif /* FC__BRIDGE_H */
