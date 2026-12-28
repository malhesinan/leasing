# vendor: outside libraries kept as this app's own files

Nothing in this app is loaded from an outside server at run time. Each file below is the unchanged file from its
official npm package, at the version the app was tested with. Checked on 25 Dec 2026: the package was downloaded
from the npm registry, its sha512 matched the hash npm publishes and npm's registry signature verified, and the
file was copied out byte for byte.

| File | Package and version | File inside the package | Bytes | SHA-256 | Licence | Used by |
|---|---|---|---|---|---|---|
| `supabase-js-2.120.0.js` | `@supabase/supabase-js@2.120.0` | `dist/umd/supabase.js` | 222,811 | `41d8bb734a812c41b876a55beb410fe817b5f3910effa2c0cae5199efdd1e474` | MIT (`supabase-js-LICENSE.txt`) | meshari-auth.js (every app start) |
| `tesseract-7.0.0/tesseract.min.js` | `tesseract.js@7.0.0` | `dist/tesseract.min.js` | 62,961 | `000c27d9cd0def655f77b36c72a389c0ab13793aa31cb4d7aab56d09c0afbc7e` | Apache-2.0 (`LICENSE.md`) | leasing-read.js |
| `tesseract-7.0.0/worker.min.js` | `tesseract.js@7.0.0` | `dist/worker.min.js` | 111,307 | `576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d` | Apache-2.0 (`LICENSE.md`) | leasing-read.js |
| `tesseract-7.0.0/core/tesseract-core-lstm.wasm.js` | `tesseract.js-core@7.0.0` | `tesseract-core-lstm.wasm.js` | 3,896,484 | `eef5f8b2f8e20e150680b20adaec4a60babafee3adbe8a94583c81fee46e8680` | Apache-2.0 (`core/LICENSE`) | the reader (one of the three, by device) |
| `tesseract-7.0.0/core/tesseract-core-simd-lstm.wasm.js` | `tesseract.js-core@7.0.0` | `tesseract-core-simd-lstm.wasm.js` | 3,899,472 | `c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38` | Apache-2.0 (`core/LICENSE`) | the reader (one of the three, by device) |
| `tesseract-7.0.0/core/tesseract-core-relaxedsimd-lstm.wasm.js` | `tesseract.js-core@7.0.0` | `tesseract-core-relaxedsimd-lstm.wasm.js` | 3,905,767 | `861a536cf9ef8e63cb644d57bab39c388f37f7d6b6f60024b741c5f6b39a59b3` | Apache-2.0 (`core/LICENSE`) | the reader (one of the three, by device) |
| `tesseract-7.0.0/lang/ara.traineddata.gz` | `@tesseract.js-data/ara@1.0.0` | `4.0.0_best_int/ara.traineddata.gz` | 1,661,906 | `f4746c44b02342dd5b3d4f0198000f47d7c49f1a229e63e0f436c0592dcd9639` | MIT | the reader (Arabic) |
| `tesseract-7.0.0/lang/eng.traineddata.gz` | `@tesseract.js-data/eng@1.0.0` | `4.0.0_best_int/eng.traineddata.gz` | 2,952,873 | `45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91` | MIT | the reader (English) |
| `pdfjs-6.5.438/pdf.min.mjs` | `pdfjs-dist@6.5.438` | `legacy/build/pdf.min.mjs` | 537,769 | `522ad2c83bc8a0010e7f0cc60d0892b77c8d2bf2c9702dc12288311d94270f42` | Apache-2.0 (`LICENSE`) | leasing-read.js (PDF pages) |
| `pdfjs-6.5.438/pdf.worker.min.mjs` | `pdfjs-dist@6.5.438` | `legacy/build/pdf.worker.min.mjs` | 1,327,591 | `b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31` | Apache-2.0 (`LICENSE`) | leasing-read.js (PDF pages) |
| `pdfjs-6.5.438/wasm/jbig2.wasm` | `pdfjs-dist@6.5.438` | `wasm/jbig2.wasm` | 103,671 | `466f45c2a61a698152fb5400c27e56ff2ceb73dcb71fde3fc366a502308eaab0` | see `wasm/LICENSE_*` | PDF.js (scanned PDFs) |
| `pdfjs-6.5.438/wasm/jbig2_nowasm_fallback.js` | `pdfjs-dist@6.5.438` | `wasm/jbig2_nowasm_fallback.js` | 132,439 | `70150223396487e1ccfef7eac61fc780074ad7fcc9e843b702a8a3bc23107494` | see `wasm/LICENSE_*` | PDF.js (scanned PDFs) |
| `pdfjs-6.5.438/wasm/openjpeg.wasm` | `pdfjs-dist@6.5.438` | `wasm/openjpeg.wasm` | 220,817 | `7ea4b2b04613370ad4e9c1162da750cc88b4b176eac0d0c164b3caff23fc0a46` | see `wasm/LICENSE_*` | PDF.js (scanned PDFs) |
| `pdfjs-6.5.438/wasm/openjpeg_nowasm_fallback.js` | `pdfjs-dist@6.5.438` | `wasm/openjpeg_nowasm_fallback.js` | 338,458 | `2855f1590e7fd7abbbf204cd13a5c09d30c92fe2c9313fb72b64aa763fe8b4f3` | see `wasm/LICENSE_*` | PDF.js (scanned PDFs) |
| `pdfjs-6.5.438/wasm/qcms_bg.wasm` | `pdfjs-dist@6.5.438` | `wasm/qcms_bg.wasm` | 96,589 | `663d86126d5f5fcb1c61490f94353e2a8375660b8c5498ab3ebab5a34b08800e` | see `wasm/LICENSE_*` | PDF.js (scanned PDFs) |
| `cairo-3.130/Cairo-Regular.ttf` | Cairo 3.130 (font) | made from google/fonts `ofl/cairo/Cairo[slnt,wght].ttf`, see below | 164,368 | `a02fd1c836bbaf3012cc5f264e3ecc0dd89420bb0968dee0367927dac433d100` | OFL 1.1 (`OFL.txt`), embedding allowed | the contract, in the PDF and inside the Word file |
| `cairo-3.130/Cairo-Bold.ttf` | Cairo 3.130 (font) | made from google/fonts `ofl/cairo/Cairo[slnt,wght].ttf`, see below | 164,516 | `9f5617d50adb30bb935cb2961a7fa0411e2cdf76ea22aea3b190d0da8c7ea894` | OFL 1.1 (`OFL.txt`), embedding allowed | the contract, in the PDF and inside the Word file |

Added 28 Dec 2026 (1.2.0): everything except supabase-js; installed with npm, which checks the published hash, and copied out byte for byte

The Cairo font is published as one variable file (SHA-256 `667c987182391c91f4e57a2f455b1794fb5e3ee6ca4ef3383e86bb690fa9c964`); the regular (400) and bold (700) files were cut from it with fontTools, because Word
can only carry fixed weights. The letters are unchanged.

npm's published hash of each package (the `dist.integrity` value):

- `@supabase/supabase-js@2.120.0`: `sha512-OYTEJXaNElU3rx1lyIIsaA2kiGGN0yKDCWRhoYfL528hHyHAjiHaQw8Hulte+xRTaUkYLOCs2USyaGiL9xgRlA==`
- `tesseract.js@7.0.0`: `sha512-exPBkd+z+wM1BuMkx/Bjv43OeLBxhL5kKWsz/9JY+DXcXdiBjiAch0V49QR3oAJqCaL5qURE0vx9Eo+G5YE7mA==`
- `tesseract.js-core@7.0.0`: `sha512-WnNH518NzmbSq9zgTPeoF8c+xmilS8rFIl1YKbk/ptuuc7p6cLNELNuPAzcmsYw450ca6bLa8j3t0VAtq435Vw==`
- `@tesseract.js-data/ara@1.0.0`: `sha512-bB60Av6dsv9LRUrlaM6SgnAwjUpdbanw9Jf3mbhDCZAhX7Cp8u7YjI8EWfCvMhH3R2QJT/2EA8cijqPANOhwaA==`
- `@tesseract.js-data/eng@1.0.0`: `sha512-mbTumm6KQPUHyzTPQaF3ObXYnx0SqqfV2nabqFVQBwD6Kl7PhGSLSzOlfFTWy0P3BjghaSKA2W9GB19Jk+ZcTg==`
- `pdfjs-dist@6.5.438`: `sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==`

To check a file again:

```
npm view <package>@<version> dist.integrity      # npm's published hash
npm pack <package>@<version>                     # downloads the package (npm checks that hash)
tar -xzf <package>-<version>.tgz
sha256sum package/<file inside the package> vendor/<file>   # the two must be equal
```

To change a version: replace the file from the new package the same way, give it the new version in its name,
update the name where it is loaded and this table, and test before publishing.
