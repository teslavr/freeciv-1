/* Minimal stand-in for ICU's ustring.h: only what Freeciv's utility/support.c
 * needs. Full ICU would add about 30 MB to the APK for one string comparison.
 * Licensed under GPL v2 or later, like Freeciv. */
#ifndef ICU_SHIM_USTRING_H
#define ICU_SHIM_USTRING_H

#include <stdint.h>

typedef uint16_t UChar;
typedef int32_t UChar32;
typedef int UErrorCode;

#define U_ZERO_ERROR 0
#define U_BUFFER_OVERFLOW_ERROR 15
#define U_STRING_NOT_TERMINATED_WARNING (-124)
#define U_FOLD_CASE_DEFAULT 0

UChar *u_strFromUTF8Lenient(UChar *dest, int32_t dest_capacity, int32_t *dest_length,
                            const char *src, int32_t src_length, UErrorCode *err);
int32_t u_strCaseCompare(const UChar *s1, int32_t length1,
                         const UChar *s2, int32_t length2,
                         uint32_t options, UErrorCode *err);
int32_t u_strlen(const UChar *s);
UChar *u_strFromUTF8(UChar *dest, int32_t dest_capacity, int32_t *dest_length,
                     const char *src, int32_t src_length, UErrorCode *err);
char *u_strToUTF8(char *dest, int32_t dest_capacity, int32_t *dest_length,
                  const UChar *src, int32_t src_length, UErrorCode *err);

#endif /* ICU_SHIM_USTRING_H */
