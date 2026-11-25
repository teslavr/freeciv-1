/* A small gettext for Android: reads .mo files of the bundled game data in the language LANGUAGE names
   (set by FreecivActivity; "en" or an unknown language means Freeciv's own English strings). */
#include <fcntl.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>

#include "libintl.h"

#define MAX_DOMAINS 8

struct catalog {
  char name[64];
  const unsigned char *data;
  uint32_t count;
  const uint32_t *originals, *translations;
};

static struct catalog catalogs[MAX_DOMAINS];
static char lang[16];
static int catalog_count;
static char current[64] = "messages";
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;

static struct catalog *catalog_of(const char *domain)
{
  struct catalog *c = NULL;
  int i;

  pthread_mutex_lock(&lock);
  for (i = 0; i < catalog_count; i++) {
    if (strcmp(catalogs[i].name, domain) == 0) {
      c = &catalogs[i];
      break;
    }
  }
  if (c == NULL && catalog_count < MAX_DOMAINS) {
    char path[600];
    const char *root = getenv("FREECIV_DATA_PATH");
    int fd;

    if (lang[0] == '\0') {
      const char *l = getenv("LANGUAGE");

      snprintf(lang, sizeof(lang), "%s", l != NULL && l[0] != '\0' && strchr(l, '/') == NULL ? l : "en");
    }
    c = &catalogs[catalog_count++];
    snprintf(c->name, sizeof(c->name), "%s", domain);
    snprintf(path, sizeof(path), "%s/locale/%s/LC_MESSAGES/%s.mo", root ? root : ".", lang, domain);
    fd = open(path, O_RDONLY);
    if (fd >= 0) {
      struct stat st;

      if (fstat(fd, &st) == 0 && st.st_size > 28) {
        void *m = mmap(NULL, st.st_size, PROT_READ, MAP_PRIVATE, fd, 0);

        if (m != MAP_FAILED && *(const uint32_t *) m == 0x950412deu) {
          const uint32_t *h = m;

          c->data = m;
          c->count = h[2];
          c->originals = (const uint32_t *) ((const char *) m + h[3]);
          c->translations = (const uint32_t *) ((const char *) m + h[4]);
        }
      }
      close(fd);
    }
  }
  pthread_mutex_unlock(&lock);
  return c;
}

/* Finds the entry by binary search; returns its index or -1 */
static int find(const struct catalog *c, const char *id)
{
  int lo = 0, hi = (int) c->count - 1;

  if (c->data == NULL) {
    return -1;
  }
  while (lo <= hi) {
    int mid = (lo + hi) / 2;
    int cmp = strcmp(id, (const char *) c->data + c->originals[mid * 2 + 1]);

    if (cmp == 0) {
      return mid;
    }
    if (cmp < 0) {
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return -1;
}

/* The Plural-Forms of the bundled catalogs */
static int plural_form(unsigned long n)
{
  if (strcmp(lang, "ru") == 0 || strcmp(lang, "uk") == 0) {
    if (n % 10 == 1 && n % 100 != 11) {
      return 0;
    }
    return n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2;
  }
  if (strcmp(lang, "pl") == 0) {
    if (n == 1) {
      return 0;
    }
    return n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2;
  }
  if (strcmp(lang, "fr") == 0 || strcmp(lang, "pt_BR") == 0) {
    return n > 1;
  }
  if (strcmp(lang, "tr") == 0 || strcmp(lang, "id") == 0 || strcmp(lang, "ja") == 0
      || strcmp(lang, "ko") == 0 || strcmp(lang, "zh_CN") == 0) {
    return 0;
  }
  return n != 1;
}

char *dgettext(const char *domain, const char *msgid)
{
  const struct catalog *c = catalog_of(domain != NULL ? domain : current);
  int i = c != NULL && msgid != NULL && msgid[0] != '\0' ? find(c, msgid) : -1;

  return i >= 0 ? (char *) c->data + c->translations[i * 2 + 1] : (char *) msgid;
}

char *gettext(const char *msgid)
{
  return dgettext(NULL, msgid);
}

char *dcgettext(const char *domain, const char *msgid, int category)
{
  return dgettext(domain, msgid);
}

char *dngettext(const char *domain, const char *msgid1, const char *msgid2, unsigned long n)
{
  const struct catalog *c = catalog_of(domain != NULL ? domain : current);
  int i = c != NULL ? find(c, msgid1) : -1;

  if (i >= 0) {
    const char *s = (const char *) c->data + c->translations[i * 2 + 1];
    uint32_t len = c->translations[i * 2];
    const char *end = s + len;
    int form = plural_form(n);

    while (form-- > 0 && s < end) {
      s += strlen(s) + 1;
    }
    if (s < end) {
      return (char *) s;
    }
  }
  return (char *) (n == 1 ? msgid1 : msgid2);
}

char *ngettext(const char *msgid1, const char *msgid2, unsigned long n)
{
  return dngettext(NULL, msgid1, msgid2, n);
}

char *textdomain(const char *domain)
{
  if (domain != NULL) {
    snprintf(current, sizeof(current), "%s", domain);
  }
  return current;
}

char *bindtextdomain(const char *domain, const char *dir)
{
  return (char *) dir;
}

char *bind_textdomain_codeset(const char *domain, const char *codeset)
{
  return (char *) codeset;
}
