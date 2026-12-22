#ifndef FUELSTRIDE_CZLIB_SHIM_H
#define FUELSTRIDE_CZLIB_SHIM_H

#include <zlib.h>

/* inflateInit2 is a macro, which Swift cannot call. Negative window bits mean raw DEFLATE, as zip
   entries are stored. */
static inline int fs_inflate_init_raw(z_stream *stream) {
    return inflateInit2(stream, -MAX_WBITS);
}

#endif
