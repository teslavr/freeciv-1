// The Freeciv engine (scripts/build-apple.sh): the client runs on a thread of its own and talks
// to the page in JSON lines; the server is a thread it starts itself.
#include <stddef.h>

void fcbridge_run(const char *logfile, void (*sink)(const char *json, size_t len));
void fcbridge_send(const char *line, size_t len);
