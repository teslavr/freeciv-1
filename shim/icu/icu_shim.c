/* Minimal stand-in for the ICU calls Freeciv makes. Case folding covers Latin,
 * Latin-1, Greek and Cyrillic, which is enough for names and commands.
 * Licensed under GPL v2 or later, like Freeciv. */
#include "unicode/ustring.h"

UChar *u_strFromUTF8Lenient(UChar *dest, int32_t cap, int32_t *out_len,
                            const char *src, int32_t src_len, UErrorCode *err)
{
  const unsigned char *s = (const unsigned char *)src;
  int32_t n = 0;
  int32_t i = 0;

  if (*err > 0) {
    return dest;
  }

  while ((src_len < 0) ? s[i] != 0 : i < src_len) {
    uint32_t c = s[i++];
    int extra = (c >= 0xF0) ? 3 : (c >= 0xE0) ? 2 : (c >= 0xC0) ? 1 : 0;

    if (extra > 0) {
      c &= 0x3F >> extra;
      while (extra-- > 0 && (s[i] & 0xC0) == 0x80) {
        c = (c << 6) | (s[i++] & 0x3F);
      }
    }
    if (c >= 0x10000) {
      /* Outside the planes we fold; keep the order stable with a surrogate pair */
      if (n + 2 <= cap) {
        dest[n] = (UChar)(0xD800 + ((c - 0x10000) >> 10));
        dest[n + 1] = (UChar)(0xDC00 + ((c - 0x10000) & 0x3FF));
      }
      n += 2;
    } else {
      if (n < cap) {
        dest[n] = (UChar)c;
      }
      n++;
    }
  }

  if (out_len != 0) {
    *out_len = n;
  }
  if (n > cap) {
    *err = U_BUFFER_OVERFLOW_ERROR;
  } else if (n == cap) {
    *err = U_STRING_NOT_TERMINATED_WARNING;
  } else {
    dest[n] = 0;
  }

  return dest;
}

static UChar fold(UChar c)
{
  if (c >= 'A' && c <= 'Z') {
    return c + 32;
  }
  if (c >= 0xC0 && c <= 0xDE && c != 0xD7) {
    return c + 32;
  }
  if (c >= 0x391 && c <= 0x3A9) { /* Greek */
    return c + 32;
  }
  if (c >= 0x410 && c <= 0x42F) { /* Cyrillic А-Я */
    return c + 32;
  }
  if (c >= 0x400 && c <= 0x40F) { /* Cyrillic Ѐ-Џ, including Ё */
    return c + 80;
  }
  return c;
}

int32_t u_strlen(const UChar *s)
{
  int32_t n = 0;

  while (s[n] != 0) {
    n++;
  }
  return n;
}

int32_t u_strCaseCompare(const UChar *s1, int32_t len1,
                         const UChar *s2, int32_t len2,
                         uint32_t options, UErrorCode *err)
{
  int32_t i = 0;

  (void)options;
  (void)err;
  if (len1 < 0) {
    len1 = u_strlen(s1);
  }
  if (len2 < 0) {
    len2 = u_strlen(s2);
  }

  while (i < len1 && i < len2) {
    UChar a = fold(s1[i]);
    UChar b = fold(s2[i]);

    if (a != b) {
      return (a < b) ? -1 : 1;
    }
    i++;
  }

  return (len1 == len2) ? 0 : (len1 < len2) ? -1 : 1;
}

UChar *u_strFromUTF8(UChar *dest, int32_t cap, int32_t *out_len,
                     const char *src, int32_t src_len, UErrorCode *err)
{
  return u_strFromUTF8Lenient(dest, cap, out_len, src, src_len, err);
}

char *u_strToUTF8(char *dest, int32_t cap, int32_t *out_len,
                  const UChar *src, int32_t src_len, UErrorCode *err)
{
  int32_t n = 0;
  int32_t i;

  if (*err > 0) {
    return dest;
  }
  if (src_len < 0) {
    src_len = u_strlen(src);
  }

  for (i = 0; i < src_len; i++) {
    uint32_t c = src[i];
    unsigned char bytes[4];
    int count;
    int j;

    if (c >= 0xD800 && c < 0xDC00 && i + 1 < src_len
        && src[i + 1] >= 0xDC00 && src[i + 1] < 0xE000) {
      c = 0x10000 + ((c - 0xD800) << 10) + (src[++i] - 0xDC00);
    }

    if (c < 0x80) {
      bytes[0] = c;
      count = 1;
    } else if (c < 0x800) {
      bytes[0] = 0xC0 | (c >> 6);
      bytes[1] = 0x80 | (c & 0x3F);
      count = 2;
    } else if (c < 0x10000) {
      bytes[0] = 0xE0 | (c >> 12);
      bytes[1] = 0x80 | ((c >> 6) & 0x3F);
      bytes[2] = 0x80 | (c & 0x3F);
      count = 3;
    } else {
      bytes[0] = 0xF0 | (c >> 18);
      bytes[1] = 0x80 | ((c >> 12) & 0x3F);
      bytes[2] = 0x80 | ((c >> 6) & 0x3F);
      bytes[3] = 0x80 | (c & 0x3F);
      count = 4;
    }

    for (j = 0; j < count; j++) {
      if (n + j < cap) {
        dest[n + j] = (char)bytes[j];
      }
    }
    n += count;
  }

  if (out_len != 0) {
    *out_len = n;
  }
  if (n > cap) {
    *err = U_BUFFER_OVERFLOW_ERROR;
  } else if (n == cap) {
    *err = U_STRING_NOT_TERMINATED_WARNING;
  } else {
    dest[n] = 0;
  }

  return dest;
}
