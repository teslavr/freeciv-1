/* Desktop test host for the Apple engine build (scripts/build-apple.sh macos): the same client and
 * in-process server the iOS app runs, driven over stdin/stdout instead of a WebView.
 * Commands come in as lines on stdin (tab-separated, as native.js sends them); events go out as
 * JSON lines on stdout. Run it through ios/host/hostcheck.py. */
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

void fcbridge_run(const char *logfile, void (*sink)(const char *json, size_t len));
void fcbridge_send(const char *line, size_t len);

static pthread_mutex_t out_lock = PTHREAD_MUTEX_INITIALIZER;

static void sink(const char *json, size_t len)
{
  pthread_mutex_lock(&out_lock);
  fwrite(json, 1, len, stdout);
  fputc('\n', stdout);
  fflush(stdout);
  pthread_mutex_unlock(&out_lock);
}

static void *client(void *log)
{
  fcbridge_run(log, sink);
  return NULL;
}

int main(int argc, char **argv)
{
  pthread_t t;
  pthread_attr_t attr;
  char *line = NULL;
  size_t cap = 0;
  ssize_t n;

  pthread_attr_init(&attr);
  pthread_attr_setstacksize(&attr, 32 * 1024 * 1024);
  pthread_create(&t, &attr, client, argc > 1 ? argv[1] : "client.log");
  while ((n = getline(&line, &cap, stdin)) > 0) {
    while (n > 0 && (line[n - 1] == '\n' || line[n - 1] == '\r')) {
      line[--n] = '\0';
    }
    fcbridge_send(line, n);
  }
  return 0;
}
