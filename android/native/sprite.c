/* The client needs sprites to exist for its tileset bookkeeping, but nothing is ever drawn with them. */
#ifdef HAVE_CONFIG_H
#include <fc_config.h>
#endif

#include "mem.h"
#include "sprite.h"

struct sprite { int w, h; };

const char **gfx_fileextensions(void)
{
  static const char *ext[] = { "png", NULL };

  return ext;
}

static struct sprite *make(int w, int h)
{
  struct sprite *s = fc_malloc(sizeof(*s));

  s->w = w;
  s->h = h;
  return s;
}

struct sprite *gui_load_gfxfile(const char *filename, bool svgflag)
{
  return make(2048, 2048);
}

struct sprite *gui_crop_sprite(struct sprite *source, int x, int y, int width, int height,
                               struct sprite *mask, int mask_offset_x, int mask_offset_y,
                               float scale, bool smooth)
{
  return make(width, height);
}

struct sprite *gui_create_sprite(int width, int height, struct color *pcolor)
{
  return make(width, height);
}

void gui_get_sprite_dimensions(struct sprite *sprite, int *width, int *height)
{
  *width = sprite->w;
  *height = sprite->h;
}

void gui_free_sprite(struct sprite *s)
{
  free(s);
}

struct sprite *gui_load_gfxnumber(int num)
{
  return make(16, 16);
}
