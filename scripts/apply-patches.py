#!/usr/bin/env python3
"""Applies the Android changes to the Freeciv tree. Safe to run repeatedly."""
import pathlib
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent / "freeciv"

PATCHES = [
    # The nation picker offers every nation, ancient and modern, not only the 50 of the Core set
    ('data/default/nationlist.ruleset',
     '[nset_core]\nname      = _("?nationset:Core")\nrule_name = "core"\n; /* TRANS: Description of \'Core\' nation set in default rulesets.\n; If you have translated all of the nations in the extended set, not\n; just these core nations, feel free to discard the words about\n; localization, rather than translating literally. */\ndescription = _("\\\nA small set of playable nations that should be fully localized into \\\nlanguages other than English.\\\n")\n[nset_extended]\nname      = _("?nationset:Extended")\nrule_name = "all"\n; /* TRANS: Description of the \'Extended\' nation set in default rulesets,\n; which contains all nations that come with Freeciv.\n; If you have only translated the Core nations, replace this\n; description to say so rather than making it a literal translation.\n; Conversely, if you have translated everything, you can get rid of the\n; caveat about localization. */\ndescription = _("\\\nThe complete set of playable nations; this allows for larger games or more \\\nvariety, but not all of these may have been localized into languages other \\\nthan English.\\\n")\n',
     '; Freeciv for Android: every nation can be chosen, so the complete set comes first (the first set is the default)\n[nset_extended]\nname      = _("?nationset:Extended")\nrule_name = "all"\n; /* TRANS: Description of the \'Extended\' nation set in default rulesets,\n; which contains all nations that come with Freeciv.\n; If you have only translated the Core nations, replace this\n; description to say so rather than making it a literal translation.\n; Conversely, if you have translated everything, you can get rid of the\n; caveat about localization. */\ndescription = _("\\\nThe complete set of playable nations; this allows for larger games or more \\\nvariety, but not all of these may have been localized into languages other \\\nthan English.\\\n")\n[nset_core]\nname      = _("?nationset:Core")\nrule_name = "core"\n; /* TRANS: Description of \'Core\' nation set in default rulesets.\n; If you have translated all of the nations in the extended set, not\n; just these core nations, feel free to discard the words about\n; localization, rather than translating literally. */\ndescription = _("\\\nA small set of playable nations that should be fully localized into \\\nlanguages other than English.\\\n")\n'),
    # Modern countries whose Freeciv city lists were short get more of their real towns
    ('data/nation/rwandan.ruleset',
     ' "Gikongoro",\n "Umutara"\n',
     ' "Gikongoro",\n "Umutara",\n "Nyagatare",\n "Kayonza",\n "Ngoma",\n "Kirehe",\n "Bugesera",\n "Nyamagabe",\n "Nyaruguru",\n "Karongi",\n "Rutsiro",\n "Nyamasheke",\n "Gicumbi",\n "Gatsibo",\n "Rulindo",\n "Gakenke",\n "Kamonyi"\n'),
    ('data/nation/tunisian.ruleset',
     '  "Al Munastir",\n  "Al Mahdiyah"\n',
     '  "Al Munastir",\n  "Al Mahdiyah",\n "Ariana",\n "Ben Arous",\n "Hammamet",\n "Jendouba",\n "Siliana",\n "Zaghouan",\n "Kebili",\n "Sidi Bouzid",\n "Djerba",\n "Tabarka",\n "Carthage (ocean)"\n'),
    ('data/nation/peruvian.ruleset',
     ' "Puno",\n "Tumbes"\n',
     ' "Puno",\n "Tumbes",\n "Chincha Alta",\n "Huaraz",\n "Moquegua",\n "Puerto Maldonado",\n "Tarapoto",\n "Moyobamba",\n "Chachapoyas",\n "Abancay",\n "Huancavelica",\n "Cerro de Pasco",\n "Jaén",\n "Huacho",\n "Paita (ocean)",\n "Ilo (ocean)",\n "Pisco (ocean)"\n'),
    ('data/nation/thai.ruleset',
     ' "Thammarat",\n "Phuket"\n',
     ' "Thammarat",\n "Phuket",\n "Nonthaburi",\n "Nakhon Si Thammarat",\n "Ubon Ratchathani",\n "Nakhon Sawan",\n "Ayutthaya (river)",\n "Sukhothai",\n "Krabi (ocean)",\n "Rayong (ocean)",\n "Trang",\n "Yala",\n "Nakhon Pathom",\n "Ratchaburi",\n "Mae Hong Son (mountains)",\n "Nan",\n "Loei"\n'),
    ('data/nation/algerian.ruleset',
     ' "El Oued",\n "Bordj Omar Driss"\n',
     ' "El Oued",\n "Bordj Omar Driss",\n "Blida",\n "Batna",\n "Djelfa",\n "Skikda (ocean)",\n "Tébessa",\n "Tiaret",\n "Mostaganem (ocean)",\n "Tizi Ouzou",\n "Médéa",\n "Ouargla",\n "Laghouat",\n "Jijel (ocean)",\n "Mascara",\n "Saïda",\n "Khenchela"\n'),
    ('data/nation/botswanan.ruleset',
     ' "Etsha",\n "Gumare"\n',
     ' "Etsha",\n "Gumare",\n "Lobatse",\n "Selebi-Phikwe",\n "Jwaneng",\n "Orapa",\n "Letlhakane",\n "Kasane (river)",\n "Mahalapye",\n "Ramotswa",\n "Tonota",\n "Bobonong",\n "Shakawe (river)",\n "Moshupa",\n "Tlokweng"\n'),
    ('data/nation/dominican.ruleset',
     ' "Rosalie",\n "Pont Cassé"\n',
     ' "Rosalie",\n "Pont Cassé",\n "Scotts Head (ocean)",\n "Delices",\n "Grand Fond",\n "Petite Savanne",\n "Bioche",\n "Penville",\n "Vieille Case",\n "Thibaud",\n "Laudat (mountains)",\n "Trafalgar",\n "Giraudel",\n "Morne Prosper"\n'),
    ('data/nation/korean.ruleset',
     ' "Kaesong",\n "Kanggye"\n',
     ' "Kaesong",\n "Kanggye",\n "Seoul (river)",\n "Busan (ocean)",\n "Incheon (ocean)",\n "Daejeon",\n "Ulsan (ocean)",\n "Suwon",\n "Changwon",\n "Pohang (ocean)",\n "Gangneung",\n "Mokpo (ocean)",\n "Yeosu (ocean)",\n "Gyeongju",\n "Andong",\n "Chuncheon",\n "Jeju (ocean)"\n'),
    ('data/nation/malaysian.ruleset',
     ' "Sibu",\n "Sandakan"\n',
     ' "Sibu",\n "Sandakan",\n "Shah Alam",\n "Subang Jaya",\n "Seri Kembangan",\n "Kajang",\n "Bintulu",\n "Tawau",\n "Lahad Datu",\n "Kuala Kangsar",\n "Teluk Intan",\n "Batu Pahat",\n "Kluang",\n "Temerloh",\n "Langkawi (ocean)",\n "Cyberjaya"\n'),
    ('data/nation/southsudanese.ruleset',
     ' "Busilia",\n "Ujugo"\n',
     ' "Busilia",\n "Ujugo",\n "Bentiu",\n "Renk",\n "Nasir",\n "Akobo",\n "Pibor",\n "Mundri",\n "Maridi",\n "Tonj",\n "Gogrial",\n "Yirol",\n "Leer",\n "Fangak",\n "Ayod",\n "Pochalla"\n'),
    # A player's city does not pick its next build by itself: with nothing ordered it stays on
    # Coinage and the interface marks it. A worklist of only Coinage means the player chose it, and
    # it stays. AI players keep the stock behaviour.
    ("server/cityturn.c",
     "/**********************************************************************//**\n"
     "  Assuming we just finished building something, find something new to\n",
     "/**********************************************************************//**\n"
     "  Leaves a city with nothing ordered: its shields go to the treasury.\n"
     "**************************************************************************/\n"
     "bool city_hold_production(struct city *pcity)\n"
     "{\n"
     "  improvement_iterate(pimprove) {\n"
     "    if (is_convert_improvement(pimprove)\n"
     "        && improvement_has_flag(pimprove, IF_GOLD)) {\n"
     "      pcity->production.kind = VUT_IMPROVEMENT;\n"
     "      pcity->production.value.building = pimprove;\n"
     "      return TRUE;\n"
     "    }\n"
     "  } improvement_iterate_end;\n"
     "  return FALSE;\n"
     "}\n"
     "\n"
     "/**********************************************************************//**\n"
     "  Assuming we just finished building something, find something new to\n"),
    ("server/cityturn.c",
     "  /* Pick the next thing off the worklist. */\n"
     "  if (worklist_change_build_target(pplayer, pcity)) {\n"
     "    return;\n"
     "  }\n",
     "  /* Coinage alone in the worklist: the player chose it, and it never finishes */\n"
     "  if (is_human(pplayer) && VUT_IMPROVEMENT == pcity->production.kind\n"
     "      && is_convert_improvement(pcity->production.value.building)\n"
     "      && worklist_length(&pcity->worklist) == 1) {\n"
     "    struct universal next;\n"
     "\n"
     "    worklist_peek_ith(&pcity->worklist, &next, 0);\n"
     "    if (are_universals_equal(&next, &pcity->production)) {\n"
     "      return;\n"
     "    }\n"
     "  }\n"
     "\n"
     "  /* Pick the next thing off the worklist. */\n"
     "  if (worklist_change_build_target(pplayer, pcity)) {\n"
     "    return;\n"
     "  }\n"
     "\n"
     "  if (is_human(pplayer) && city_hold_production(pcity)) {\n"
     "    return;\n"
     "  }\n"),
    ("server/cityturn.h",
     "void choose_build_target(struct player *pplayer, struct city *pcity);\n",
     "bool city_hold_production(struct city *pcity);\n"
     "void choose_build_target(struct player *pplayer, struct city *pcity);\n"),
    ("server/citytools.c",
     "  city_choose_build_default(nmap, pcity);\n"
     "  pcity->id = identity_number();\n",
     "  city_choose_build_default(nmap, pcity);\n"
     "  if (is_human(pplayer)) {\n"
     "    city_hold_production(pcity);\n"
     "  }\n"
     "  pcity->id = identity_number();\n"),
    # Leaving Coinage costs nothing: those shields were not spent on anything of another kind
    ("common/city.c",
     "    if (is_wonder(pcity->changed_from.value.building)) {\n"
     "      orig_class = PCT_WONDER;\n",
     "    if (is_convert_improvement(pcity->changed_from.value.building)) {\n"
     "      orig_class = PCT_LAST;\n"
     "    } else if (is_wonder(pcity->changed_from.value.building)) {\n"
     "      orig_class = PCT_WONDER;\n"),
    # The city's governor. A goal set by the player is kept as a city option, so the server knows it and
    # saves it. With a goal set and nothing ordered, the city picks its build at the start of a turn, or
    # at once when the goal is set. It uses the AI's own valuation with the goal's output weighted up,
    # and never picks a wonder or a boat. Without a goal the city waits for the player.
    ("common/city.h",
     "#define SPECENUM_VALUE2NAME \"Tax_Specialists\"\n",
     "#define SPECENUM_VALUE2NAME \"Tax_Specialists\"\n"
     "/* The governor's goal: the city picks its own production for it */\n"
     "#define SPECENUM_VALUE3 CITYO_GOV_FOOD\n"
     "#define SPECENUM_VALUE3NAME \"Gov_Food\"\n"
     "#define SPECENUM_VALUE4 CITYO_GOV_SHIELDS\n"
     "#define SPECENUM_VALUE4NAME \"Gov_Shields\"\n"
     "#define SPECENUM_VALUE5 CITYO_GOV_SCIENCE\n"
     "#define SPECENUM_VALUE5NAME \"Gov_Science\"\n"
     "#define SPECENUM_VALUE6 CITYO_GOV_GOLD\n"
     "#define SPECENUM_VALUE6NAME \"Gov_Gold\"\n"),
    ("common/ai.h",
     "    void (*build_adv_adjust_want)(struct player *pplayer, struct city *wonder_city);\n",
     "    void (*build_adv_adjust_want)(struct player *pplayer, struct city *wonder_city);\n"
     "\n"
     "    /* Called for a human player's city whose governor picks what to build. */\n"
     "    void (*governor_choose_build)(struct player *pplayer, struct city *pcity,\n"
     "                                  struct universal *target, bool *found);\n"),
    ("ai/classic/classicai.c",
     "/**********************************************************************//**\n"
     "  Call default ai with classic ai type as parameter.\n"
     "**************************************************************************/\n"
     "static void cai_city_alloc(struct city *pcity)\n",
     "/**********************************************************************//**\n"
     "  Call default ai with classic ai type as parameter.\n"
     "**************************************************************************/\n"
     "static void cai_governor_choose_build(struct player *pplayer, struct city *pcity,\n"
     "                                      struct universal *target, bool *found)\n"
     "{\n"
     "  struct ai_type *deftype = classic_ai_get_self();\n"
     "\n"
     "  *found = dai_governor_choose_build(deftype, pplayer, pcity, target);\n"
     "}\n"
     "\n"
     "/**********************************************************************//**\n"
     "  Call default ai with classic ai type as parameter.\n"
     "**************************************************************************/\n"
     "static void cai_city_alloc(struct city *pcity)\n"),
    ("ai/classic/classicai.c",
     "  ai->funcs.build_adv_adjust_want = cai_build_adv_adjust;\n",
     "  ai->funcs.build_adv_adjust_want = cai_build_adv_adjust;\n"
     "  ai->funcs.governor_choose_build = cai_governor_choose_build;\n"),
    ("ai/default/daicity.h",
     "void dai_build_adv_adjust(struct ai_type *ait, struct player *pplayer,\n",
     "bool dai_governor_choose_build(struct ai_type *ait, struct player *pplayer,\n"
     "                               struct city *pcity, struct universal *target);\n"
     "void dai_build_adv_adjust(struct ai_type *ait, struct player *pplayer,\n"),
    ("ai/default/daisettler.h",
     "void contemplate_new_city(struct ai_type *ait, struct city *pcity);\n",
     "adv_want dai_founder_want(struct ai_type *ait, struct city *pcity,\n"
     "                          struct unit_type *utype);\n"
     "void contemplate_new_city(struct ai_type *ait, struct city *pcity);\n"),
    ("ai/default/daisettler.c",
     "/*************************************************************************//**\n"
     "  Reset ai settler engine.\n"
     "*****************************************************************************/\n",
     "/*************************************************************************//**\n"
     "  How much a human player's city wants a founder, by the best place within\n"
     "  walking distance. contemplate_new_city() is only for AI players.\n"
     "*****************************************************************************/\n"
     "adv_want dai_founder_want(struct ai_type *ait, struct city *pcity,\n"
     "                          struct unit_type *utype)\n"
     "{\n"
     "  struct player *pplayer = city_owner(pcity);\n"
     "  struct unit *virtualunit = unit_virtual_create(pplayer, pcity, utype, 0);\n"
     "  struct cityresult *result;\n"
     "  adv_want want = 0;\n"
     "\n"
     "  unit_tile_set(virtualunit, city_tile(pcity));\n"
     "  citymap_turn_init(pplayer);\n"
     "  result = find_best_city_placement(ait, virtualunit, FALSE, FALSE);\n"
     "  if (result != NULL) {\n"
     "    want = result->result;\n"
     "    cityresult_destroy(result);\n"
     "  }\n"
     "  unit_virtual_destroy(virtualunit);\n"
     "  dai_auto_settler_reset(ait, pplayer);\n"
     "\n"
     "  return want;\n"
     "}\n"
     "\n"
     "/*************************************************************************//**\n"
     "  Reset ai settler engine.\n"
     "*****************************************************************************/\n"),
    ("ai/default/daicity.c",
     "/**********************************************************************//**\n"
     "  Is it ok for advisor code to consider given city as wonder city?\n",
     "/**********************************************************************//**\n"
     "  Another of the player's cities is already building this unit type.\n"
     "**************************************************************************/\n"
     "static bool dai_other_city_builds(struct player *pplayer, struct city *pcity,\n"
     "                                  const struct unit_type *utype)\n"
     "{\n"
     "  city_list_iterate(pplayer->cities, acity) {\n"
     "    if (acity != pcity && VUT_UTYPE == acity->production.kind\n"
     "        && acity->production.value.utype == utype) {\n"
     "      return TRUE;\n"
     "    }\n"
     "  } city_list_iterate_end;\n"
     "\n"
     "  return FALSE;\n"
     "}\n"
     "\n"
     "/**********************************************************************//**\n"
     "  What the governor leaves out although the AI values it. A goal of developing\n"
     "  the city never asks for military buildings. The AI's value for more room or\n"
     "  more content citizens doesn't depend on whether the city needs them yet.\n"
     "**************************************************************************/\n"
     "static bool dai_governor_skips(const struct city *pcity,\n"
     "                               const struct impr_type *pimprove)\n"
     "{\n"
     "  struct universal source = {\n"
     "    .kind = VUT_IMPROVEMENT,\n"
     "    .value = {.building = pimprove}\n"
     "  };\n"
     "\n"
     "  effect_list_iterate(get_req_source_effects(&source), peffect) {\n"
     "    switch (peffect->type) {\n"
     "    case EFT_DEFEND_BONUS:\n"
     "    case EFT_VETERAN_BUILD:\n"
     "    case EFT_NUKE_PROOF:\n"
     "      return TRUE;\n"
     "    case EFT_SIZE_ADJ:\n"
     "    case EFT_SIZE_UNLIMIT:\n"
     "      if (city_can_grow_to(pcity, city_size_get(pcity) + 2)) {\n"
     "        return TRUE;\n"
     "      }\n"
     "      break;\n"
     "    case EFT_MAKE_CONTENT:\n"
     "      if (pcity->feel[CITIZEN_UNHAPPY][FEELING_FINAL] == 0\n"
     "          && pcity->feel[CITIZEN_ANGRY][FEELING_FINAL] == 0\n"
     "          && city_specialists(pcity) == 0) {\n"
     "        return TRUE;\n"
     "      }\n"
     "      break;\n"
     "    default:\n"
     "      break;\n"
     "    }\n"
     "  } effect_list_iterate_end;\n"
     "\n"
     "  return FALSE;\n"
     "}\n"
     "\n"
     "/**********************************************************************//**\n"
     "  What a human player's city builds when its governor chooses: a defender\n"
     "  if it has none, otherwise whichever of a building, a worker and a founder\n"
     "  the AI's valuation likes most, with the governor's goal weighted up.\n"
     "  Wonders stay the player's choice. Returns FALSE if nothing is worth it.\n"
     "**************************************************************************/\n"
     "bool dai_governor_choose_build(struct ai_type *ait, struct player *pplayer,\n"
     "                               struct city *pcity, struct universal *target)\n"
     "{\n"
     "  const struct civ_map *nmap = &(wld.map);\n"
     "  struct adv_data *adv = adv_data_get(pplayer, NULL);\n"
     "  struct ai_plr *ai = dai_plr_data_get(ait, pplayer, NULL);\n"
     "  struct ai_city *city_data = def_ai_city_data(pcity, ait);\n"
     "  Continent_id place = tile_continent(city_tile(pcity));\n"
     "  struct unit_type *utype;\n"
     "  adv_want best = 0;\n"
     "  bool found = FALSE;\n"
     "  int food = adv->food_priority, shield = adv->shield_priority;\n"
     "  int science = adv->science_priority, gold = adv->gold_priority;\n"
     "\n"
     "  if (!adv->phase_is_initialized) {\n"
     "    return FALSE;\n"
     "  }\n"
     "\n"
     "  if (assess_defense_quadratic(ait, pcity) == 0) {\n"
     "    struct adv_choice choice;\n"
     "\n"
     "    adv_init_choice(&choice);\n"
     "    if (dai_process_defender_want(ait, nmap, pplayer, pcity, 1, &choice, 0)\n"
     "        && can_city_build_unit_now(nmap, pcity, choice.value.utype)) {\n"
     "      target->kind = VUT_UTYPE;\n"
     "      target->value.utype = choice.value.utype;\n"
     "      return TRUE;\n"
     "    }\n"
     "  }\n"
     "\n"
     "  if (is_city_option_set(pcity, CITYO_GOV_FOOD)) {\n"
     "    adv->food_priority *= 3;\n"
     "  } else if (is_city_option_set(pcity, CITYO_GOV_SHIELDS)) {\n"
     "    adv->shield_priority *= 3;\n"
     "  } else if (is_city_option_set(pcity, CITYO_GOV_SCIENCE)) {\n"
     "    adv->science_priority *= 3;\n"
     "  } else if (is_city_option_set(pcity, CITYO_GOV_GOLD)) {\n"
     "    adv->gold_priority *= 3;\n"
     "  }\n"
     "\n"
     "  dai_build_adv_init(ait, pplayer);\n"
     "  improvement_iterate(pimprove) {\n"
     "    pcity->server.adv->building_want[improvement_index(pimprove)] = 0;\n"
     "  } improvement_iterate_end;\n"
     "  improvement_iterate(pimprove) {\n"
     "    if (can_player_build_improvement_later(pplayer, pimprove)) {\n"
     "      adjust_improvement_wants_by_effects(ait, pplayer, pcity, pimprove,\n"
     "                                          city_has_building(pcity, pimprove));\n"
     "    }\n"
     "  } improvement_iterate_end;\n"
     "\n"
     "  adv->food_priority = food;\n"
     "  adv->shield_priority = shield;\n"
     "  adv->science_priority = science;\n"
     "  adv->gold_priority = gold;\n"
     "\n"
     "  improvement_iterate(pimprove) {\n"
     "    adv_want want = pcity->server.adv->building_want[improvement_index(pimprove)]\n"
     "      * 60 / MAX(1, impr_build_shield_cost(pcity, pimprove));\n"
     "\n"
     "    if (IG_IMPROVEMENT == pimprove->genus && want > best\n"
     "        && can_city_build_improvement_now(pcity, pimprove)\n"
     "        && !dai_governor_skips(pcity, pimprove)) {\n"
     "      best = want;\n"
     "      target->kind = VUT_IMPROVEMENT;\n"
     "      target->value.building = pimprove;\n"
     "      found = TRUE;\n"
     "    }\n"
     "  } improvement_iterate_end;\n"
     "\n"
     "  contemplate_terrain_improvements(ait, pcity);\n"
     "  utype = city_data->worker_type;\n"
     "  if (utype != NULL && city_data->worker_want > best\n"
     "      && can_city_build_unit_now(nmap, pcity, utype)\n"
     "      && pcity->surplus[O_FOOD] > utype_upkeep_cost(utype, pplayer, O_FOOD)\n"
     "      && !dai_other_city_builds(pplayer, pcity, utype)\n"
     "      && (place < 0 || ai->stats.workers[place] < adv->stats.cities[place])) {\n"
     "    best = city_data->worker_want;\n"
     "    target->kind = VUT_UTYPE;\n"
     "    target->value.utype = utype;\n"
     "    found = TRUE;\n"
     "  }\n"
     "\n"
     "  /* One founder at a time: the player sends it, so nothing frees the site for the next */\n"
     "  utype = game.scenario.prevent_new_cities ? NULL\n"
     "    : best_role_unit(pcity, action_id_get_role(ACTION_FOUND_CITY));\n"
     "  if (utype != NULL && utype_pop_value(utype, pcity) < city_size_get(pcity)\n"
     "      && pcity->surplus[O_FOOD] >= utype_upkeep_cost(utype, pplayer, O_FOOD)\n"
     "      && !dai_other_city_builds(pplayer, pcity, utype)) {\n"
     "    bool waiting = FALSE;\n"
     "\n"
     "    unit_list_iterate(pplayer->units, punit) {\n"
     "      if (utype_can_do_action(unit_type_get(punit), ACTION_FOUND_CITY)) {\n"
     "        waiting = TRUE;\n"
     "        break;\n"
     "      }\n"
     "    } unit_list_iterate_end;\n"
     "\n"
     "    if (!waiting) {\n"
     "      adv_want want = dai_founder_want(ait, pcity, utype);\n"
     "\n"
     "      if (adv->max_num_cities <= city_list_size(pplayer->cities)) {\n"
     "        want /= 100;\n"
     "      }\n"
     "      if (want > best) {\n"
     "        target->kind = VUT_UTYPE;\n"
     "        target->value.utype = utype;\n"
     "        found = TRUE;\n"
     "      }\n"
     "    }\n"
     "  }\n"
     "\n"
     "  return found;\n"
     "}\n"
     "\n"
     "/**********************************************************************//**\n"
     "  Is it ok for advisor code to consider given city as wonder city?\n"),
    # The phone has no spaceship plan to place the parts on, so each part takes its place when built.
    # Stock Freeciv leaves a human player's parts aside until a whole turn passed without placing them.
    ("server/cityturn.c",
     "#include \"advdata.h\"\n",
     "#include \"advdata.h\"\n#include \"advspace.h\"\n"),
    ("server/cityturn.c",
     "    if (space_part) {\n      /* space ship part build */\n",
     "    if (space_part) {\n      if (is_human(pplayer)) {\n        adv_spaceship_autoplace(pplayer, &pplayer->spaceship);\n      }\n      /* space ship part build */\n"),
    ("server/cityturn.c",
     "#include \"achievements.h\"\n",
     "#include \"achievements.h\"\n"
     "#include \"ai.h\"\n"),
    ("server/cityturn.c",
     "  Leaves a city with nothing ordered: its shields go to the treasury.\n",
     "  A city with a governor's goal and nothing ordered picks its next build.\n"
     "  Coinage the player chose is in the worklist, so it stays.\n"
     "**************************************************************************/\n"
     "void city_governor_choose(struct player *pplayer, struct city *pcity)\n"
     "{\n"
     "  struct universal target;\n"
     "  bool found = FALSE;\n"
     "\n"
     "  if (!is_human(pplayer)\n"
     "      || (!is_city_option_set(pcity, CITYO_GOV_FOOD)\n"
     "          && !is_city_option_set(pcity, CITYO_GOV_SHIELDS)\n"
     "          && !is_city_option_set(pcity, CITYO_GOV_SCIENCE)\n"
     "          && !is_city_option_set(pcity, CITYO_GOV_GOLD))\n"
     "      || VUT_IMPROVEMENT != pcity->production.kind\n"
     "      || !is_convert_improvement(pcity->production.value.building)\n"
     "      || !worklist_is_empty(&pcity->worklist)) {\n"
     "    return;\n"
     "  }\n"
     "\n"
     "  CALL_PLR_AI_FUNC(governor_choose_build, pplayer, pplayer, pcity, &target, &found);\n"
     "  if (found) {\n"
     "    change_build_target(pplayer, pcity, &target, E_IMP_AUTO);\n"
     "  }\n"
     "}\n"
     "\n"
     "/**********************************************************************//**\n"
     "  Leaves a city with nothing ordered: its shields go to the treasury.\n"),
    ("server/cityturn.h",
     "bool city_hold_production(struct city *pcity);\n",
     "bool city_hold_production(struct city *pcity);\n"
     "void city_governor_choose(struct player *pplayer, struct city *pcity);\n"),
    ("server/cityhand.c",
     "  pcity->city_options = options;\n"
     "  pcity->wlcb = wlcb;\n"
     "\n"
     "  send_city_info(pplayer, pcity);\n",
     "  pcity->city_options = options;\n"
     "  pcity->wlcb = wlcb;\n"
     "\n"
     "  city_governor_choose(pplayer, pcity);\n"
     "  send_city_info(pplayer, pcity);\n"),
    ("server/srv_main.c",
     "    if (is_human(pplayer)) {\n"
     "      building_advisor(pplayer);\n"
     "    }\n",
     "    if (is_human(pplayer)) {\n"
     "      building_advisor(pplayer);\n"
     "      city_list_iterate(pplayer->cities, pcity) {\n"
     "        city_governor_choose(pplayer, pcity);\n"
     "      } city_list_iterate_end;\n"
     "    }\n"),
    # Exploring for the player's own units. The stock rule discounts distance so steeply that a unit
    # takes the nearest unknown tile and keeps walking in one line, leaving gaps on both sides. This
    # one spreads out from the player's cities and keeps exploring units apart. AI players keep the
    # stock rule, its balance depends on it.
    ("server/advisors/autoexplorer.c",
     "/**********************************************************************//**\n"
     "  Handle eXplore mode of a unit (explorers are always in eXplore mode\n",
     "/* Where each exploring unit is heading. Only a hint, so a lost entry does no harm. */\n"
     "#define EVEN_SLOTS 64\n"
     "static struct {\n"
     "  int unit_id;\n"
     "  int tile;\n"
     "} even_targets[EVEN_SLOTS];\n"
     "\n"
     "/* In moves of one tile: what a tile farther from home costs, what a tile that\n"
     "   uncovers more is worth, how far apart exploring units keep */\n"
     "#define EVEN_HOME   0.4\n"
     "#define EVEN_GAIN   1.5\n"
     "#define EVEN_APART  8.0\n"
     "#define EVEN_CROWD  0.5\n"
     "#define EVEN_HUT    8.0\n"
     "\n"
     "static struct tile *even_explore_target(struct unit *punit,\n"
     "                                        struct pf_parameter *parameter)\n"
     "{\n"
     "  struct player *pplayer = unit_owner(punit);\n"
     "  const struct unit_type *ptype = unit_type_get(punit);\n"
     "  int radius_sq = ptype->vision_radius_sq;\n"
     "  double per_move = (utype_has_flag(ptype, UTYF_IGTER) && MOVE_COST_IGTER > 0\n"
     "                     ? MOVE_COST_IGTER : SINGLE_MOVE);\n"
     "  const struct civ_map *nmap = &(wld.map);\n"
     "  struct tile *others[32];\n"
     "  int nothers = 0, slot = punit->id % EVEN_SLOTS;\n"
     "  int kept = (even_targets[slot].unit_id == punit->id\n"
     "              ? even_targets[slot].tile : -1);\n"
     "  double best_score = FC_INFINITY;\n"
     "  double most_bonus = EVEN_GAIN * log(1 + 4 * radius_sq) + EVEN_HUT;\n"
     "  struct tile *best = NULL;\n"
     "  struct pf_map *pfm;\n"
     "\n"
     "  unit_list_iterate(pplayer->units, other) {\n"
     "    if (other != punit && other->ssa_controller == SSA_AUTOEXPLORE\n"
     "        && nothers < ARRAY_SIZE(others)) {\n"
     "      int oslot = other->id % EVEN_SLOTS;\n"
     "      struct tile *there = (even_targets[oslot].unit_id == other->id\n"
     "                            ? index_to_tile(nmap, even_targets[oslot].tile) : NULL);\n"
     "\n"
     "      others[nothers++] = there != NULL ? there : unit_tile(other);\n"
     "    }\n"
     "  } unit_list_iterate_end;\n"
     "\n"
     "  pfm = pf_map_new(parameter);\n"
     "\n"
     "  /* A unit that changes its mind every turn only walks back and forth:\n"
     "     it goes on to its target as long as there is something to uncover there. */\n"
     "  if (kept >= 0) {\n"
     "    struct tile *target = index_to_tile(nmap, kept);\n"
     "\n"
     "    if (target != NULL && target != unit_tile(punit)\n"
     "        && map_is_known(target, pplayer)\n"
     "        && player_may_explore(target, pplayer, ptype)\n"
     "        && pf_map_move_cost(pfm, target) != PF_IMPOSSIBLE_MC) {\n"
     "      bool useful = unit_can_enter_hut(punit, target);\n"
     "\n"
     "      circle_iterate(nmap, target, radius_sq, near) {\n"
     "        useful = useful || !map_is_known(near, pplayer);\n"
     "      } circle_iterate_end;\n"
     "      if (useful) {\n"
     "        pf_map_destroy(pfm);\n"
     "        return target;\n"
     "      }\n"
     "    }\n"
     "  }\n"
     "\n"
     "  pf_map_move_costs_iterate(pfm, ptile, move_cost, FALSE) {\n"
     "    double moves = move_cost / per_move, score = moves;\n"
     "    int unknown = 0, i;\n"
     "    bool hut;\n"
     "\n"
     "    /* Nothing farther away can beat the best one any more */\n"
     "    if (moves - most_bonus > best_score) {\n"
     "      break;\n"
     "    }\n"
     "    if (ptile == unit_tile(punit)) {\n"
     "      continue;\n"
     "    }\n"
     "    circle_iterate(nmap, ptile, radius_sq, near) {\n"
     "      if (!map_is_known(near, pplayer)) {\n"
     "        unknown++;\n"
     "      }\n"
     "    } circle_iterate_end;\n"
     "    hut = unit_can_enter_hut(punit, ptile);\n"
     "    if ((unknown == 0 && !hut)\n"
     "        || !player_may_explore(ptile, pplayer, ptype)) {\n"
     "      continue;\n"
     "    }\n"
     "    if (city_list_size(pplayer->cities) > 0) {\n"
     "      int nearest = FC_INFINITY;\n"
     "\n"
     "      city_list_iterate(pplayer->cities, pcity) {\n"
     "        nearest = MIN(nearest, sq_map_distance(ptile, city_tile(pcity)));\n"
     "      } city_list_iterate_end;\n"
     "      score += EVEN_HOME * sqrt(nearest);\n"
     "    }\n"
     "    if (unknown > 0) {\n"
     "      score -= EVEN_GAIN * log(unknown);\n"
     "    }\n"
     "    for (i = 0; i < nothers; i++) {\n"
     "      double apart = sqrt(sq_map_distance(ptile, others[i]));\n"
     "\n"
     "      if (apart < EVEN_APART) {\n"
     "        score += EVEN_CROWD * (EVEN_APART - apart);\n"
     "      }\n"
     "    }\n"
     "    if (hut) {\n"
     "      score -= EVEN_HUT;\n"
     "    }\n"
     "    if (score < best_score) {\n"
     "      best_score = score;\n"
     "      best = ptile;\n"
     "    }\n"
     "  } pf_map_move_costs_iterate_end;\n"
     "  pf_map_destroy(pfm);\n"
     "\n"
     "  if (best != NULL) {\n"
     "    even_targets[slot].unit_id = punit->id;\n"
     "    even_targets[slot].tile = tile_index(best);\n"
     "  }\n"
     "  return best;\n"
     "}\n"
     "\n"
     "/**********************************************************************//**\n"
     "  Handle eXplore mode of a unit (explorers are always in eXplore mode\n"),
    ("server/advisors/autoexplorer.c",
     "  pfm = pf_map_new(&parameter);\n"
     "  pf_map_move_costs_iterate(pfm, ptile, move_cost, FALSE) {\n"
     "    int desirable;\n",
     "  if (is_human(pplayer)) {\n"
     "    best_tile = even_explore_target(punit, &parameter);\n"
     "  } else {\n"
     "  pfm = pf_map_new(&parameter);\n"
     "  pf_map_move_costs_iterate(pfm, ptile, move_cost, FALSE) {\n"
     "    int desirable;\n"),
    ("server/advisors/autoexplorer.c",
     "  pf_map_destroy(pfm);\n"
     "\n"
     "  TIMING_LOG(AIT_EXPLORER, TIMER_STOP);\n",
     "  pf_map_destroy(pfm);\n"
     "  }\n"
     "\n"
     "  TIMING_LOG(AIT_EXPLORER, TIMER_STOP);\n"),

    # A computer player garrisons every city. The stock AI above the easy levels builds a defender
    # only once it sees a threat, and counts on the soldiers it starts with; here everyone starts
    # with a single Settlers unit, so its cities stood empty for the whole early game.
    ("ai/default/daimilitary.c",
     "  if (has_handicap(pplayer, H_DANGER) && 0 == total_danger) {\n"
     "    /* Has to have some danger\n"
     "     * Otherwise grave_danger will be ignored. */\n"
     "    city_data->danger = 1;\n"
     "  } else {\n",
     "  if (has_handicap(pplayer, H_DANGER) && 0 == total_danger) {\n"
     "    /* Has to have some danger\n"
     "     * Otherwise grave_danger will be ignored. */\n"
     "    city_data->danger = 1;\n"
     "  } else if (0 == total_danger && !dai_city_has_garrison(pcity)) {\n"
     "    /* An empty city is always worth one defender */\n"
     "    city_data->danger = 1;\n"
     "  } else {\n"),
    ("ai/default/daimilitary.c",
     "static unsigned int assess_danger(struct ai_type *ait,\n"
     "                                  const struct civ_map *nmap,\n"
     "                                  struct city *pcity,\n"
     "                                  player_unit_list_getter ul_cb);\n",
     "/**********************************************************************//**\n"
     "  Does a soldier able to defend stand in the city?\n"
     "**************************************************************************/\n"
     "static bool dai_city_has_garrison(const struct city *pcity)\n"
     "{\n"
     "  unit_list_iterate(city_tile(pcity)->units, punit) {\n"
     "    if (!unit_has_type_flag(punit, UTYF_CIVILIAN) && 0 < unit_type_get(punit)->defense_strength\n"
     "        && unit_owner(punit) == city_owner(pcity)) {\n"
     "      return TRUE;\n"
     "    }\n"
     "  } unit_list_iterate_end;\n"
     "  return FALSE;\n"
     "}\n"
     "\n"
     "static unsigned int assess_danger(struct ai_type *ait,\n"
     "                                  const struct civ_map *nmap,\n"
     "                                  struct city *pcity,\n"
     "                                  player_unit_list_getter ul_cb);\n"),

    # The server ships as a fake .so in the app's native library directory,
    # the only place Android lets an app exec from.
    ("client/connectdlg_common.c",
     "      /* These won't return on success */\n"
     "#ifdef FREECIV_APPIMAGE\n",
     "      /* These won't return on success */\n"
     "#ifdef __ANDROID__\n"
     "      if (getenv(\"FREECIV_SERVER_BIN\") != NULL) {\n"
     "        execv(getenv(\"FREECIV_SERVER_BIN\"), argv);\n"
     "      }\n"
     "#endif /* __ANDROID__ */\n"
     "#ifdef FREECIV_APPIMAGE\n"),

    # Nothing is drawn with the tileset's images, so they are not shipped. These phone-interface
    # changes hold for the iOS build too (FREECIV_INPROC_SERVER, scripts/build-apple.sh).
    ("client/tilespec.c",
     "  const char **gfx_fileexts, *gfx_fileext;\n"
     "  struct sprite *s;\n"
     "\n",
     "  const char **gfx_fileexts, *gfx_fileext;\n"
     "  struct sprite *s;\n"
     "\n"
     "#if defined(__ANDROID__) || defined(FREECIV_INPROC_SERVER)\n"
     "  return load_gfxfile(gfx_filename, svgflag);\n"
     "#endif\n"),

    ("client/tilespec.c",
     "tilespec_gfx_filename(const char *gfx_filename,\n                                   const char *tset_name)\n{\n",
     "tilespec_gfx_filename(const char *gfx_filename,\n                                   const char *tset_name)\n{\n"
     "#if defined(__ANDROID__) || defined(FREECIV_INPROC_SERVER)\n"
     "  return gfx_filename;\n"
     "#endif\n"),

    # Every game event also goes to the interface's journal.
    ("client/climisc.c",
     "  /* Get the original text. */\n"
     "  featured_text_to_plain_text(featured_text, plain_text,\n"
     "                              sizeof(plain_text), &tags, conn_id != -1);\n",
     "  /* Get the original text. */\n"
     "  featured_text_to_plain_text(featured_text, plain_text,\n"
     "                              sizeof(plain_text), &tags, conn_id != -1);\n"
     "#if defined(__ANDROID__) || defined(FREECIV_INPROC_SERVER)\n"
     "  {\n"
     "    extern void bridge_event(const char *text, struct tile *ptile, int event, int turn, int conn_id);\n"
     "\n"
     "    bridge_event(plain_text, ptile, event, turn, conn_id);\n"
     "  }\n"
     "#endif\n"),

    # One tileset is shipped, the client only needs it for its bookkeeping.
    ("client/options.c",
     "void fill_topo_ts_default(void)\n{\n",
     "void fill_topo_ts_default(void)\n{\n"
     "#if defined(__ANDROID__) || defined(FREECIV_INPROC_SERVER)\n"
     "  sz_strlcpy(gui_options.default_tileset_square_name, \"amplio2\");\n"
     "  sz_strlcpy(gui_options.default_tileset_hex_name, \"amplio2\");\n"
     "  sz_strlcpy(gui_options.default_tileset_isohex_name, \"amplio2\");\n"
     "  sz_strlcpy(gui_options.default_tileset_name, \"amplio2\");\n"
     "  return;\n"
     "#endif\n"),

    # The WebView draws the map, the client never does.
    ("client/mapview_common.c",
     "void update_map_canvas(int canvas_x, int canvas_y, int width, int height)\n{\n",
     "void update_map_canvas(int canvas_x, int canvas_y, int width, int height)\n{\n"
     "#if defined(__ANDROID__) || defined(FREECIV_INPROC_SERVER)\n"
     "  return;\n"
     "#endif\n"),

    # Every encoding is UTF-8 on Android, and bionic's iconv can keep reporting
    # E2BIG here, which makes the retry loop below grow its buffer forever.
    ("utility/fciconv.c",
     "                            char *buf, size_t bufsz)\n"
     "{\n"
     "#ifdef HAVE_ICONV\n"
     "  iconv_t cd = iconv_open(to, from);\n",
     "                            char *buf, size_t bufsz)\n"
     "{\n"
     "#if defined(__ANDROID__) || defined(FREECIV_INPROC_SERVER)\n"
     "  if (buf == NULL) {\n"
     "    return fc_strdup(text);\n"
     "  }\n"
     "  fc_snprintf(buf, bufsz, \"%s\", text);\n"
     "  return buf;\n"
     "#elif defined(HAVE_ICONV)\n"
     "  iconv_t cd = iconv_open(to, from);\n"),

    # The game is played on the classic rules (the first two Civilizations are the reference). With the stock
    # default the server starts on civ2civ3 and only switches when a game is created, so the Civilopedia in the
    # menu would describe rules nobody plays.
    ("common/game.h",
     '#define GAME_DEFAULT_RULESETDIR      "civ2civ3"\n#endif /* FREECIV_WEB */',
     '#define GAME_DEFAULT_RULESETDIR      "classic"\n#endif /* FREECIV_WEB */'),

    # Research is the player's choice, as in the original Civilization: the server never picks one for
    # a human player, neither at the start of a game nor when a turn ends with nothing chosen. Bulbs
    # made meanwhile are kept and go to the technology the player picks. AI players keep the stock behaviour.
    ("server/techtools.c",
     "/************************************************************************//**\n"
     "  Choose a free tech.\n",
     "/************************************************************************//**\n"
     "  Whether an AI player shares this research, so the server may choose for it.\n"
     "****************************************************************************/\n"
     "bool research_has_ai(const struct research *presearch)\n"
     "{\n"
     "  research_players_iterate(presearch, aplayer) {\n"
     "    if (is_ai(aplayer)) {\n"
     "      return TRUE;\n"
     "    }\n"
     "  } research_players_iterate_end;\n"
     "  return FALSE;\n"
     "}\n"
     "\n"
     "/************************************************************************//**\n"
     "  Choose a free tech.\n"),
    ("server/techtools.h",
     "void choose_random_tech(struct research *presearch);\n",
     "void choose_random_tech(struct research *presearch);\n"
     "bool research_has_ai(const struct research *presearch);\n"),
    ("server/techtools.c",
     "    next_tech = research_goal_step(research, research->tech_goal);\n"
     "    if (A_UNSET != next_tech) {\n"
     "      choose_tech(research, next_tech);\n"
     "    } else {\n"
     "      choose_random_tech(research);\n"
     "    }\n",
     "    next_tech = research_goal_step(research, research->tech_goal);\n"
     "    if (A_UNSET != next_tech) {\n"
     "      choose_tech(research, next_tech);\n"
     "    } else if (research_has_ai(research)) {\n"
     "      choose_random_tech(research);\n"
     "    }\n"),
    ("server/srv_main.c",
     "      if (A_UNSET != next_tech) {\n"
     "        choose_tech(presearch, next_tech);\n"
     "      } else {\n"
     "        choose_random_tech(presearch);\n"
     "      }\n",
     "      if (A_UNSET != next_tech) {\n"
     "        choose_tech(presearch, next_tech);\n"
     "      } else if (research_has_ai(presearch)) {\n"
     "        choose_random_tech(presearch);\n"
     "      }\n"),
    # Bulbs stay free to spend for one turn only, after that switching research costs a penalty. Bulbs
    # made while nothing is studied stay free until the player picks, or waiting would lose them.
    ("server/srv_main.c",
     "  phase_players_iterate(pplayer) {\n"
     "    research_get(pplayer)->free_bulbs = 0;\n"
     "  } phase_players_iterate_end;\n",
     "  phase_players_iterate(pplayer) {\n"
     "    if (research_get(pplayer)->researching != A_UNSET) {\n"
     "      research_get(pplayer)->free_bulbs = 0;\n"
     "    }\n"
     "  } phase_players_iterate_end;\n"),
    # A finished technology goes out to the client before the next one is chosen, and nothing sent the
    # choice afterwards: after a village gave the technology being studied, the interface kept showing it
    # as the current research until the turn ended, so the player was never asked what to study next.
    ("server/techtools.c",
     "    if (A_UNSET != next_tech) {\n"
     "      choose_tech(presearch, next_tech);\n"
     "    } else {\n"
     "      presearch->researching = A_UNSET;\n"
     "    }\n"
     "  }\n",
     "    if (A_UNSET != next_tech) {\n"
     "      choose_tech(presearch, next_tech);\n"
     "    } else {\n"
     "      presearch->researching = A_UNSET;\n"
     "    }\n"
     "    send_research_info(presearch, NULL);\n"
     "  }\n"),
    # The levels of the app: see the comment in the ruleset text below
    ("data/default/ai_effects.ruleset",
     '[effect_ai_restricted_science]\n',
     '; Freeciv for Android: the three levels of the app. Stock Easy, Normal and Hard play alike, so the\n; app uses Novice, Hard and Cheating and sets them apart here. The easy rival makes fewer shields;\n; taking food from it as well leaves it with one town for the whole game. The strong rival gets\n; more of everything on top of the stock science bonus. Measured with scripts/aitrial.py.\n\n[effect_ai_app_easy_shield]\ntype    = "Output_Bonus"\nvalue   = -20\nreqs    =\n    { "type", "name", "range"\n      "AI", "Novice", "Player"\n      "OutputType", "Shield", "Local"\n    }\n\n[effect_ai_app_strong_shield]\ntype    = "Output_Bonus"\nvalue   = 25\nreqs    =\n    { "type", "name", "range"\n      "AI", "Cheating", "Player"\n      "OutputType", "Shield", "Local"\n    }\n\n[effect_ai_app_strong_food]\ntype    = "Output_Bonus"\nvalue   = 20\nreqs    =\n    { "type", "name", "range"\n      "AI", "Cheating", "Player"\n      "OutputType", "Food", "Local"\n    }\n\n[effect_ai_app_strong_gold]\ntype    = "Output_Bonus"\nvalue   = 25\nreqs    =\n    { "type", "name", "range"\n      "AI", "Cheating", "Player"\n      "OutputType", "Gold", "Local"\n    }\n\n[effect_ai_restricted_science]\n'),
    # Aggression by level. The stock AI declares wars but weighs each attacker alone against the
    # garrison of its target, finds the first one not worth its shields, and never raises an army.
    # Hard and Cheating keep a war party in every city near an enemy, trust their soldiers more than
    # the odds say, count on taking a city before they outnumber its garrison, and turn sooner on a
    # neighbour with few soldiers. Novice plays as before. Measured with scripts/aitrial.py.
    ('ai/default/daiunit.h',
     '  (ptype->attack_strength > ptype->transport_capacity)\n#define POTENTIALLY_HOSTILE_PLAYER(ait, pplayer, aplayer)               \\\n',
     '  (ptype->attack_strength > ptype->transport_capacity)\n/* How bold a player is on the offensive: 0 is the stock AI, which attacks a city only when the\n * shields it expects to destroy outweigh those it expects to lose. Hard is 1, Cheating 2. */\n#define DAI_BOLDNESS(pplayer)                                             \\\n  ((pplayer)->ai_common.skill_level == AI_LEVEL_CHEATING ? 2              \\\n   : (pplayer)->ai_common.skill_level == AI_LEVEL_HARD ? 1 : 0)\n#define POTENTIALLY_HOSTILE_PLAYER(ait, pplayer, aplayer)               \\\n'),
    ('ai/default/daiunit.c',
     '\n      if (0 < reserves && (can_occupy\n',
     '\n      if (!is_barbarian(pplayer) && reserves < 2 * DAI_BOLDNESS(pplayer)) {\n        /* A bold player counts on taking the city without waiting to outnumber its garrison */\n        reserves = 2 * DAI_BOLDNESS(pplayer);\n      }\n      if (0 < reserves && (can_occupy\n'),
    ('ai/default/daiunit.c',
     '      attack *= attack;\n      /* Avoiding handling upkeep aggregation this way -- Syela */\n',
     '      attack *= attack;\n      if (!is_barbarian(pplayer)) {\n        /* ... and trusts its soldiers more than the odds say */\n        attack += attack * DAI_BOLDNESS(pplayer) / 2;\n      }\n      /* Avoiding handling upkeep aggregation this way -- Syela */\n'),
    ('ai/default/daimilitary.c',
     '/**********************************************************************//**\n  This function should assign a value to choice and want and type,\n',
     '/**********************************************************************//**\n  How many attackers each city of a player keeps for an offensive, and how\n  much it wants the next one. The stock AI weighs every attacker alone\n  against the defenders of its target, finds the first one not worth its\n  shields, and so never raises an army. The upper levels raise one anyway.\n**************************************************************************/\nstatic int dai_war_party_size(const struct player *pplayer, adv_want *want)\n{\n  switch (pplayer->ai_common.skill_level) {\n  case AI_LEVEL_HARD:\n    *want = 300;\n    return 1;\n  case AI_LEVEL_CHEATING:\n    *want = 500;\n    return 2;\n  default:\n    *want = 0;\n    return 0;\n  }\n}\n\n/**********************************************************************//**\n  Is there a city this city\'s soldiers could march on: one of a player we\n  are at war with, or are about to be, on our continent and not too far?\n**************************************************************************/\nstatic bool dai_war_party_has_target(struct ai_type *ait,\n                                     struct player *pplayer,\n                                     struct city *pcity)\n{\n  Continent_id cont = tile_continent(city_tile(pcity));\n\n  players_iterate_alive(aplayer) {\n    if (aplayer == pplayer || is_barbarian(aplayer)\n        || NEVER_MET(pplayer, aplayer)\n        || !(WAR(pplayer, aplayer)\n             || dai_diplomacy_get(ait, pplayer, aplayer)->countdown >= 0)) {\n      continue;\n    }\n    city_list_iterate(aplayer->cities, acity) {\n      if (tile_continent(city_tile(acity)) == cont\n          && real_map_distance(city_tile(pcity), city_tile(acity)) <= 24) {\n        return TRUE;\n      }\n    } city_list_iterate_end;\n  } players_iterate_alive_end;\n\n  return FALSE;\n}\n\n/**********************************************************************//**\n  Asks for an attacker while the city\'s share of the war party is not full.\n  A city that is itself in danger or has no garrison looks after that first.\n**************************************************************************/\nstatic void dai_consider_war_party(struct ai_type *ait, struct player *pplayer,\n                                   struct city *pcity,\n                                   struct unit_type *punittype,\n                                   struct adv_choice *choice)\n{\n  adv_want want;\n  int size = dai_war_party_size(pplayer, &want);\n  int have = 0;\n  struct ai_city *city_data = def_ai_city_data(pcity, ait);\n\n  if (size <= 0 || punittype == NULL || choice->want >= want\n      || city_data->grave_danger > 0 || !dai_city_has_garrison(pcity)\n      || pcity->surplus[O_SHIELD] < 2\n      || !dai_war_party_has_target(ait, pplayer, pcity)) {\n    return;\n  }\n\n  unit_list_iterate(pcity->units_supported, punit) {\n    const struct unit_type *ptype = unit_type_get(punit);\n\n    if (IS_ATTACKER(ptype) && !unit_has_type_flag(punit, UTYF_CIVILIAN)\n        && ptype->attack_strength >= ptype->defense_strength\n        && uclass_has_flag(utype_class(ptype), UCF_CAN_OCCUPY_CITY) == uclass_has_flag(utype_class(punittype), UCF_CAN_OCCUPY_CITY)) {\n      have++;\n    }\n  } unit_list_iterate_end;\n\n  if (have < size) {\n    choice->value.utype = punittype;\n    choice->type = CT_ATTACKER;\n    choice->want = want;\n    choice->need_boat = FALSE;\n    adv_choice_set_use(choice, "war party");\n  }\n}\n\n/**********************************************************************//**\n  This function should assign a value to choice and want and type,\n'),
    ('ai/default/daimilitary.c',
     '    unit_virtual_destroy(virtualunit);\n  }\n\n  /* Consider a hunter */\n',
     '    unit_virtual_destroy(virtualunit);\n  }\n  dai_consider_war_party(ait, pplayer, pcity, punittype, choice);\n\n  /* Consider a hunter */\n'),
    ('ai/default/daidiplomacy.c',
     '\n  /* Modify by love. Increase the divisor to make ai go to war earlier */\n',
     '\n  /* A bold player is drawn to a neighbour who keeps fewer than two soldiers a city */\n  if (DAI_BOLDNESS(pplayer) > 0 && want > 0) {\n    int soldiers = 0;\n\n    unit_list_iterate(target->units, punit) {\n      if (!unit_has_type_flag(punit, UTYF_CIVILIAN)\n          && 0 < unit_type_get(punit)->defense_strength) {\n        soldiers++;\n      }\n    } unit_list_iterate_end;\n    if (soldiers < 2 * city_list_size(target->cities)) {\n      want += want * DAI_BOLDNESS(pplayer) / 2;\n    }\n  }\n\n  /* Modify by love. Increase the divisor to make ai go to war earlier */\n'),
    ('ai/default/daidiplomacy.c',
     '    if (aplayer == best_target && best_desire > 0) {\n      int reduction = MIN(best_desire, MAX_AI_LOVE / 20);\n\n',
     '    if (aplayer == best_target && best_desire > 0) {\n      /* A bold player turns against its chosen victim sooner */\n      int reduction = MIN(best_desire, MAX_AI_LOVE / 20)\n                      * (2 + DAI_BOLDNESS(pplayer)) / 2;\n\n'),

    # iOS forbids fork(): with FREECIV_INPROC_SERVER the server runs on a thread of the app.
    # scripts/build-apple.sh builds the server separately with -Dexit=fcsrv_exit and hides its
    # symbols, so its copy of common/ does not meet the client's.
    ('client/connectdlg_common.c',
     '#define HAVE_USABLE_FORK\n#endif\n',
     '#define HAVE_USABLE_FORK\n#endif\n\n#ifdef FREECIV_INPROC_SERVER\n/* The server is a thread of this process, see the end of server/civserver.c */\n#include <sys/wait.h>\n#define HAVE_USABLE_FORK\npid_t fcsrv_spawn(char **argv);\npid_t fcsrv_waitpid(pid_t pid, int *status, int options);\nint fcsrv_kill(pid_t pid, int sig);\n#define waitpid fcsrv_waitpid\n#define kill fcsrv_kill\n#endif /* FREECIV_INPROC_SERVER */\n'),
    ('client/connectdlg_common.c',
     '    server_pid = fork();\n    server_quitting = FALSE;\n',
     '#ifdef FREECIV_INPROC_SERVER\n    server_pid = fcsrv_spawn(argv);\n#else\n    server_pid = fork();\n#endif\n    server_quitting = FALSE;\n'),
    ('server/civserver.c',
     '**************************************************************************/\nint main(int argc, char *argv[])\n{\n  int inx;\n',
     '**************************************************************************/\n#ifdef FREECIV_INPROC_SERVER\n#define main fcsrv_real_main\nint fcsrv_real_main(int argc, char *argv[]);\n#endif\nint main(int argc, char *argv[])\n{\n  int inx;\n'),
    ('server/civserver.c',
     '#undef  HARDCODED_OPT\n}\n#endif /* GENERATING_MAC */\n',
     r"""#undef  HARDCODED_OPT
}
#endif /* GENERATING_MAC */

#ifdef FREECIV_INPROC_SERVER
/* The server as a thread of the app. exit() in this build is fcsrv_exit(), which returns to
 * the start of the thread instead of ending the process; the client starts, waits for and
 * stops the thread with these stand-ins for fork(), waitpid() and kill(). */
#include <pthread.h>
#include <setjmp.h>
#include <sys/wait.h>

static jmp_buf fcsrv_jump;
static pthread_t fcsrv_thread;
static volatile int fcsrv_state;  /* 0 no thread, 1 running, 2 finished */
static int fcsrv_argc;
static char **fcsrv_argv;
static pid_t fcsrv_id = 4000;
volatile int fcsrv_quit_flag = 0;

void fcsrv_exit(int code)
{
  (void) code;
  longjmp(fcsrv_jump, 1);
}

static void *fcsrv_thread_main(void *arg)
{
  (void) arg;
  if (setjmp(fcsrv_jump) == 0) {
    fcsrv_real_main(fcsrv_argc, fcsrv_argv);
  }
  fcsrv_state = 2;
  return NULL;
}

static void fcsrv_join(void)
{
  int i;

  pthread_join(fcsrv_thread, NULL);
  for (i = 0; i < fcsrv_argc; i++) {
    free(fcsrv_argv[i]);
  }
  free(fcsrv_argv);
  fcsrv_argv = NULL;
  fcsrv_argc = 0;
  fcsrv_state = 0;
}

pid_t fcsrv_spawn(char **argv)
{
  pthread_attr_t attr;
  int n = 0, i;

  if (fcsrv_state != 0) {
    fcsrv_quit_flag = 1;
    fcsrv_join();
  }
  while (argv[n] != NULL) {
    n++;
  }
  fcsrv_argv = calloc(n + 1, sizeof(char *));
  for (i = 0; i < n; i++) {
    fcsrv_argv[i] = strdup(argv[i]);
  }
  fcsrv_argc = n;
  fcsrv_quit_flag = 0;
  fcsrv_state = 1;
  pthread_attr_init(&attr);
  /* The AI and the map generator recurse deeply; a thread's default stack is 512 KB */
  pthread_attr_setstacksize(&attr, 32 * 1024 * 1024);
  if (pthread_create(&fcsrv_thread, &attr, fcsrv_thread_main, NULL) != 0) {
    pthread_attr_destroy(&attr);
    fcsrv_state = 0;
    return -1;
  }
  pthread_attr_destroy(&attr);
  return ++fcsrv_id;
}

pid_t fcsrv_waitpid(pid_t pid, int *status, int options)
{
  if (status != NULL) {
    *status = 0;
  }
  if (fcsrv_state == 0 || pid != fcsrv_id) {
    return -1;
  }
  if ((options & WNOHANG) && fcsrv_state == 1) {
    return 0;
  }
  fcsrv_join();
  return pid;
}

int fcsrv_kill(pid_t pid, int sig)
{
  (void) sig;
  if (pid == fcsrv_id && fcsrv_state == 1) {
    fcsrv_quit_flag = 1;
  }
  return 0;
}
#endif /* FREECIV_INPROC_SERVER */
"""),
    ('server/srv_signal.c',
     'void setup_interrupt_handlers(void)\n{\n',
     'void setup_interrupt_handlers(void)\n{\n#ifdef FREECIV_INPROC_SERVER\n  /* The server is a thread of the app, the process signals belong to the app */\n  signal(SIGPIPE, SIG_IGN);\n  return;\n#endif\n'),
    ('server/sernet.c',
     'static bool no_input = FALSE;\n',
     '#ifdef FREECIV_INPROC_SERVER\n/* A thread of the app has no console */\nstatic bool no_input = TRUE;\nextern volatile int fcsrv_quit_flag;\n#else\nstatic bool no_input = FALSE;\n#endif\n'),
    ('server/sernet.c',
     '    con_prompt_on();   /* accepting new input */\n\n    if (force_end_of_sniff) {\n',
     '    con_prompt_on();   /* accepting new input */\n\n#ifdef FREECIV_INPROC_SERVER\n    if (fcsrv_quit_flag) {\n      /* The client asked the thread to stop, as kill() would */\n      server_quit();\n    }\n#endif\n\n    if (force_end_of_sniff) {\n'),
    # A server thread can start again: everything server_quit() frees must be set up anew,
    # and the next start registers the AI types again (ai_type_by_name() takes the first match)
    ('server/srv_main.c',
     '  CALL_FUNC_EACH_AI(module_close);\n  timing_log_free();\n',
     '  CALL_FUNC_EACH_AI(module_close);\n#ifdef FREECIV_INPROC_SERVER\n  while (ai_type_get_count() > 0) {\n    ai_type_dealloc();\n  }\n#endif\n  timing_log_free();\n'),
    ('server/srv_main.c',
     '  if (eot_timer != NULL) {\n    timer_destroy(eot_timer);\n  }\n  set_server_state(S_S_OVER);\n',
     '  if (eot_timer != NULL) {\n    timer_destroy(eot_timer);\n    eot_timer = NULL;\n  }\n  set_server_state(S_S_OVER);\n'),
    ('utility/fc_cmdline.c',
     '    cmdline_value_list_destroy(cmdline_values);\n  }\n',
     '    cmdline_value_list_destroy(cmdline_values);\n    cmdline_values = NULL;\n  }\n'),
    # The iOS SDK has getentropy() in its library but declares it nowhere; /dev/urandom serves there
    ('utility/randseed.c',
     'static bool generate_seed_getentropy(randseed *ret)\n{\n#if HAVE_GETENTROPY\n',
     'static bool generate_seed_getentropy(randseed *ret)\n{\n#if HAVE_GETENTROPY && (!defined(FREECIV_INPROC_SERVER) || defined(HAVE_SYS_RANDOM_H))\n'),
    # Civilization 1's garrison. Stock Freeciv keeps one soldier in a town and adds more only for
    # enemies a few moves away, so Hard and Cheating left about half their towns empty at turn 30
    # (Novice fewer, as it always thinks itself in danger). Civ1 (see the reconstruction in
    # github.com/sjmelia/civd, ECONOMY.C find_slot and UNITAI.C) keeps size / 4 + 1 defenders whatever
    # it sees, builds nothing else while short of them, and never moves a fortified one out. Here:
    # the same norm, one more in the capital's reckoning, and on Hard and Cheating one more in a town
    # near a neighbour without peace or on a coast such a neighbour can sail to. Freeciv's own
    # reaction to threats works on top. Measured with scripts/garrisoncheck.py and scripts/aitrial.py.
    ("ai/default/daimilitary.c",
     "struct adv_choice *military_advisor_choose_build(struct ai_type *ait,\n",
     "/**********************************************************************//**\n"
     "  Can a unit of this type be part of a town's standing garrison?\n"
     "**************************************************************************/\n"
     "bool dai_garrison_type(const struct unit_type *ptype)\n"
     "{\n"
     "  return !utype_has_flag(ptype, UTYF_CIVILIAN) && 0 < ptype->defense_strength\n"
     "    && uclass_has_flag(utype_class(ptype), UCF_CAN_OCCUPY_CITY)\n"
     "    && (utype_has_role(ptype, L_DEFEND_GOOD) || utype_has_role(ptype, L_DEFEND_OK));\n"
     "}\n"
     "\n"
     "/**********************************************************************//**\n"
     "  How many soldiers of the standing garrison stand in the town.\n"
     "**************************************************************************/\n"
     "int dai_garrison_count(const struct city *pcity)\n"
     "{\n"
     "  int n = 0;\n"
     "\n"
     "  unit_list_iterate(city_tile(pcity)->units, punit) {\n"
     "    if (unit_owner(punit) == city_owner(pcity) && dai_garrison_type(unit_type_get(punit))) {\n"
     "      n++;\n"
     "    }\n"
     "  } unit_list_iterate_end;\n"
     "  return n;\n"
     "}\n"
     "\n"
     "/**********************************************************************//**\n"
     "  Is the town near a neighbour without peace, or on a coast such a\n"
     "  neighbour can sail to?\n"
     "**************************************************************************/\n"
     "static bool dai_city_exposed(const struct civ_map *nmap, struct player *pplayer,\n"
     "                             const struct city *pcity)\n"
     "{\n"
     "  struct advance *sail = advance_by_rule_name(\"Navigation\");\n"
     "  bool coast = is_terrain_class_near_tile(nmap, city_tile(pcity), TC_OCEAN);\n"
     "\n"
     "  players_iterate_alive(aplayer) {\n"
     "    if (aplayer == pplayer || is_barbarian(aplayer) || NEVER_MET(pplayer, aplayer)\n"
     "        || pplayers_in_peace(pplayer, aplayer)) {\n"
     "      continue;\n"
     "    }\n"
     "    if (coast && sail != NULL\n"
     "        && research_invention_state(research_get(aplayer), advance_number(sail)) == TECH_KNOWN) {\n"
     "      return TRUE;\n"
     "    }\n"
     "    city_list_iterate(aplayer->cities, acity) {\n"
     "      if (real_map_distance(city_tile(pcity), city_tile(acity)) <= 8) {\n"
     "        return TRUE;\n"
     "      }\n"
     "    } city_list_iterate_end;\n"
     "  } players_iterate_alive_end;\n"
     "  return FALSE;\n"
     "}\n"
     "\n"
     "/**********************************************************************//**\n"
     "  How many defenders the town keeps whatever it sees coming.\n"
     "**************************************************************************/\n"
     "int dai_garrison_norm(const struct civ_map *nmap, struct player *pplayer,\n"
     "                      const struct city *pcity)\n"
     "{\n"
     "  int norm;\n"
     "\n"
     "  if (is_barbarian(pplayer) || !is_ai(pplayer)) {\n"
     "    return 0;\n"
     "  }\n"
     "  norm = city_size_get(pcity) / (is_capital(pcity) ? 3 : 4) + 1;\n"
     "  if ((pplayer->ai_common.skill_level == AI_LEVEL_HARD\n"
     "       || pplayer->ai_common.skill_level == AI_LEVEL_CHEATING)\n"
     "      && dai_city_exposed(nmap, pplayer, pcity)) {\n"
     "    norm++;\n"
     "  }\n"
     "  return norm;\n"
     "}\n"
     "\n"
     "struct adv_choice *military_advisor_choose_build(struct ai_type *ait,\n"),
    ("ai/default/daimilitary.c",
     "  } /* Ok, don't need to defend */\n",
     "  } /* Ok, don't need to defend */\n"
     "\n"
     "  /* The standing garrison comes before anything else: an empty town before\n"
     "   * even an emergency elsewhere, a short one before anything domestic. */\n"
     "  {\n"
     "    int norm = dai_garrison_norm(nmap, pplayer, pcity);\n"
     "    int have = dai_garrison_count(pcity);\n"
     "\n"
     "    if (have < norm) {\n"
     "      struct adv_choice gchoice;\n"
     "\n"
     "      adv_init_choice(&gchoice);\n"
     "      if (dai_process_defender_want(ait, nmap, pplayer, pcity, 100, &gchoice, 0)\n"
     "          && dai_garrison_type(gchoice.value.utype)) {\n"
     "        gchoice.want = have == 0 ? DAI_WANT_MILITARY_EMERGENCY : DAI_WANT_DOMESTIC_MAX + 1;\n"
     "        if (gchoice.want > choice->want) {\n"
     "          adv_choice_copy(choice, &gchoice);\n"
     "          adv_choice_set_use(choice, \"garrison\");\n"
     "        }\n"
     "      }\n"
     "      adv_deinit_choice(&gchoice);\n"
     "    }\n"
     "  }\n"),
    ("ai/default/daimilitary.h",
     "int assess_defense(struct ai_type *ait, struct city *pcity);\n",
     "int assess_defense(struct ai_type *ait, struct city *pcity);\n"
     "bool dai_garrison_type(const struct unit_type *ptype);\n"
     "int dai_garrison_count(const struct city *pcity);\n"
     "int dai_garrison_norm(const struct civ_map *nmap, struct player *pplayer,\n"
     "                      const struct city *pcity);\n"),
    # The garrison is picked first in each town, strongest first, and stays home
    ("ai/default/daiunit.c",
     "    martless_unhappy += entertainers; /* We want to use martial law instead\n"
     "                                       * of entertainers. */\n",
     "    martless_unhappy += entertainers; /* We want to use martial law instead\n"
     "                                       * of entertainers. */\n"
     "\n"
     "    {\n"
     "      int norm = dai_garrison_norm(&(wld.map), pplayer, pcity);\n"
     "\n"
     "      while (count < norm) {\n"
     "        int best_want = 0;\n"
     "        struct unit *best = NULL;\n"
     "\n"
     "        unit_list_iterate(pcity->tile->units, punit) {\n"
     "          if (def_ai_unit_data(punit, ait)->task == AIUNIT_NONE\n"
     "              && unit_owner(punit) == pplayer\n"
     "              && dai_garrison_type(unit_type_get(punit))) {\n"
     "            int want = assess_defense_unit(ait, pcity, punit, FALSE);\n"
     "\n"
     "            if (want > best_want || best == NULL) {\n"
     "              best_want = want;\n"
     "              best = punit;\n"
     "            }\n"
     "          }\n"
     "        } unit_list_iterate_end;\n"
     "        if (best == NULL) {\n"
     "          break;\n"
     "        }\n"
     "        total_defense += best_want;\n"
     "        dai_unit_new_task(ait, best, AIUNIT_DEFEND_HOME, pcity->tile);\n"
     "        count++;\n"
     "      }\n"
     "    }\n"),
    ("ai/default/daiunit.c",
     "  if (unit_role_defender(unit_type_get(punit))) {\n"
     "    /* This is a defending unit that doesn't need to stay put.\n",
     "  if (unit_role_defender(unit_type_get(punit))\n"
     "      && unit_data->task != AIUNIT_DEFEND_HOME) {\n"
     "    /* This is a defending unit that doesn't need to stay put.\n"),
    # An empty town buys its first defender even from no shields, as a new town needs five to ten
    # turns to make one. It has to happen here: stock 3.2.6 resets every town's want before
    # dai_spend_gold() looks at them, so that function never buys anything.
    ("ai/default/daicity.c",
     "  city_list_iterate(pplayer->cities, pcity) {\n"
     "    dai_city_choose_build(ait, pplayer, pcity);\n"
     "\n",
     "  city_list_iterate(pplayer->cities, pcity) {\n"
     "    dai_city_choose_build(ait, pplayer, pcity);\n"
     "    if (def_ai_city_data(pcity, ait)->choice.type == CT_DEFENDER\n"
     "        && VUT_UTYPE == pcity->production.kind\n"
     "        && !pcity->did_buy && pcity->anarchy == 0\n"
     "        && dai_garrison_count(pcity) == 0\n"
     "        && dai_garrison_norm(&(wld.map), pplayer, pcity) > 0\n"
     "        && city_production_buy_gold_cost(pcity) > 0\n"
     "        && pplayer->economic.gold >= city_production_buy_gold_cost(pcity)) {\n"
     "      really_handle_city_buy(pplayer, pcity);\n"
     "    }\n"
     "\n"),
    # Stock Freeciv turns a wanted soldier into the barracks that would make it a veteran, at half
    # the want: a new town that needed its first defender built 30 shields of barracks first and
    # stood empty for 15 turns or more. A town short of its garrison now builds the soldier.
    ("ai/default/daimilitary.c",
     "      || city_production_unit_veteran_level(pcity, choice->value.utype)) {\n"
     "    return;\n"
     "  }\n"
     "\n"
     "  /*  N.B.: have to check that we haven't already built the building --mck */\n",
     "      || city_production_unit_veteran_level(pcity, choice->value.utype)) {\n"
     "    return;\n"
     "  }\n"
     "  if (choice->type == CT_DEFENDER\n"
     "      && dai_garrison_count(pcity) < dai_garrison_norm(&(wld.map), city_owner(pcity), pcity)) {\n"
     "    return;\n"
     "  }\n"
     "\n"
     "  /*  N.B.: have to check that we haven't already built the building --mck */\n"),
]

# The phone interface replaces the client's own graphics: the stub client, which has game
# logic and no drawing, is built as a library for the Java side to load and run.
NATIVE = ROOT.parent / "android" / "native"
shutil.copy(NATIVE / "bridge.c", ROOT / "client/gui-stub/bridge.c")
shutil.copy(NATIVE / "bridge.h", ROOT / "client/gui-stub/bridge.h")
shutil.copy(NATIVE / "sprite.c", ROOT / "client/gui-stub/sprite.c")

meson = ROOT / "meson.build"
text = meson.read_text()
if "build_target('freeciv-stub'," not in text:
    start = text.index("executable('freeciv-stub',")
    end = text.index("  install: true,\n", start)
    block = text[start:end].replace("executable('freeciv-stub',", "build_target('freeciv-stub',")
    block = block.replace("  'client/gui-stub/gui_main.c',\n", "  'client/gui-stub/gui_main.c',\n  'client/gui-stub/bridge.c',\n")
    block += "  target_type: host_system == 'android' ? 'shared_library' : 'executable',\n  link_args: host_system == 'android' ? ['-llog'] : [],\n"
    text = text[:start] + block + text[end:]
    meson.write_text(text)
    print("patched meson.build")


def body(rel, signature, code):
    """Replaces a stub function's body with a call into the bridge. Safe to repeat."""
    path = ROOT / rel
    text = path.read_text()
    start = text.index(signature)
    open_at = text.index("\n{\n", start) + 3
    close_at = text.index("\n}\n", open_at - 1) + 1
    text = text[:open_at] + code + text[close_at:]
    if '#include "bridge.h"' not in text:
        at = text.index('#include "')
        text = text[:at] + '#include "bridge.h"\n' + text[at:]
        # fc_config has to stay first
        text = text.replace('#include "bridge.h"\n', '', 1)
        last = text.rindex('#include "', 0, text.index(signature))
        end = text.index("\n", last) + 1
        text = text[:end] + '#include "bridge.h"\n' + text[end:]
    path.write_text(text)


# The stock callback table leaves these out, and the client calls them
cb = ROOT / "client/gui_cbsetter.c"
text = cb.read_text()
if "funcs->tileset_type_set" not in text:
    text = text.replace('#include "chatline_g.h"\n', '#include "canvas_g.h"\n#include "chatline_g.h"\n#include "diplodlg_g.h"\n')
    text = text.replace("  funcs->popup_image = gui_popup_image;\n", """  funcs->popup_image = gui_popup_image;
  funcs->tileset_type_set = gui_tileset_type_set;
  funcs->load_gfxnumber = gui_load_gfxnumber;
  funcs->canvas_put_sprite_full_scaled = gui_canvas_put_sprite_full_scaled;
  funcs->gui_init_meeting = gui_gui_init_meeting;
  funcs->gui_recv_cancel_meeting = gui_gui_recv_cancel_meeting;
  funcs->gui_prepare_clause_updt = gui_gui_prepare_clause_updt;
  funcs->gui_recv_create_clause = gui_gui_recv_create_clause;
  funcs->gui_recv_remove_clause = gui_gui_recv_remove_clause;
  funcs->gui_recv_accept_treaty = gui_gui_recv_accept_treaty;
  funcs->request_action_confirmation = gui_request_action_confirmation;
""")
    cb.write_text(text)

# Translations are compiled by scripts/po2mo.py and read by shim/intl, gettext tools are not needed
text = meson.read_text()
text = text.replace("if get_option('nls')\n  subdir('translations/core')", "if false\n  subdir('translations/core')")
meson.write_text(text)

H = "client/gui-stub/"
body(H + "graphics.c", "bool gui_is_view_supported(enum ts_type type)", "  return TRUE;\n")
body(H + "gui_main.c", "int gui_ui_main(int argc, char *argv[])", "  bridge_main_loop();\n  return EXIT_SUCCESS;\n")
body(H + "gui_main.c", "void gui_add_net_input(int sock)", "  bridge_set_net(sock);\n")
body(H + "gui_main.c", "void gui_remove_net_input(void)", "  bridge_set_net(-1);\n")
body(H + "gui_main.c", "void gui_add_idle_callback(void (callback)(void *), void *data)", "  bridge_add_idle(callback, data);\n")
body(H + "pages.c", "void gui_real_set_client_page(enum client_pages page)", "  stub_page = page;\n  bridge_page(page);\n")
body(H + "pages.c", "enum client_pages gui_get_current_client_page(void)", "  return stub_page;\n")
text = (ROOT / (H + "pages.c")).read_text()
DECL = "static enum client_pages stub_page = PAGE_MAIN;\n"
text = text.replace(DECL + "\n", "")
text = text.replace('#include "bridge.h"\n', '#include "bridge.h"\n\n' + DECL, 1)
(ROOT / (H + "pages.c")).write_text(text)
body(H + "chatline.c", "void gui_real_output_window_append(const char *astring,", "  bridge_message(astring);\n")
body(H + "dialogs.c", "void popup_notify_dialog(const char *caption, const char *headline,", "  bridge_notify(headline, lines);\n")
body(H + "dialogs.c", "void popup_notify_goto_dialog(const char *headline, const char *lines,", "  bridge_notify(headline, lines);\n")
body(H + "dialogs.c", "void popup_pillage_dialog(struct unit *punit, bv_extras may_pillage)", "  bridge_pillage(punit, may_pillage);\n")
body(H + "dialogs.c", "void gui_popup_combat_info(int attacker_unit_id, int defender_unit_id,", "  bridge_combat(attacker_unit_id, defender_unit_id, attacker_hp, defender_hp, make_att_veteran, make_def_veteran);\n")
body(H + "dialogs.c", "void popup_action_selection(struct unit *actor_unit,", "  bridge_actions(actor_unit, target_city, target_unit, target_tile, target_extra, act_probs);\n")
body(H + "dialogs.c", "int action_selection_actor_unit(void)", "  return bridge_action_field(0);\n")
body(H + "dialogs.c", "int action_selection_target_city(void)", "  return bridge_action_field(1);\n")
body(H + "dialogs.c", "int action_selection_target_unit(void)", "  return bridge_action_field(2);\n")
body(H + "dialogs.c", "int action_selection_target_tile(void)", "  return bridge_action_field(3);\n")
body(H + "dialogs.c", "int action_selection_target_extra(void)", "  return bridge_action_field(4);\n")
body(H + "dialogs.c", "void action_selection_close(void)", "  bridge_actions_closed();\n")
body(H + "dialogs.c", "void show_tech_gained_dialog(Tech_type_id tech)", "  bridge_tech_gained(tech);\n")
body(H + "diplodlg.c", "void gui_gui_init_meeting(struct Treaty *ptreaty, struct player *they,", "  bridge_treaty(ptreaty, they);\n")
body(H + "diplodlg.c", "void gui_gui_recv_accept_treaty(struct Treaty *ptreaty, struct player *they)", "  bridge_treaty(ptreaty, they);\n")
body(H + "diplodlg.c", "void gui_gui_recv_create_clause(struct Treaty *ptreaty, struct player *they)", "  bridge_treaty(ptreaty, they);\n")
body(H + "diplodlg.c", "void gui_gui_recv_remove_clause(struct Treaty *ptreaty, struct player *they)", "  bridge_treaty(ptreaty, they);\n")
body(H + "diplodlg.c", "void gui_gui_recv_cancel_meeting(struct Treaty *ptreaty, struct player *they,", "  bridge_treaty_closed(they);\n")
body(H + "dialogs.c", "void gui_request_action_confirmation(const char *expl,", "  action_confirmation(data, TRUE);\n")
body(H + "repodlgs.c", "void endgame_report_dialog_player(const struct packet_endgame_player *packet)", "  bridge_endgame(packet->player_id, packet->score, packet->winner);\n")
body(H + "mapctrl.c", "void popup_newcity_dialog(struct unit *punit, const char *suggestname)", "  bridge_city_name(punit, suggestname);\n")

for rel, old, new in PATCHES:
    path = ROOT / rel
    text = path.read_text()
    if new in text:
        continue
    if text.count(old) != 1:
        sys.exit(f"{rel}: expected exactly one match for:\n{old}")
    path.write_text(text.replace(old, new))
    print(f"patched {rel}")
