# Third-party notices

Averages.io redistributes the following third-party material. Each is used under
its own license, reproduced below as those licenses require.

---

## NSFW detection model weights

**Files:** `public/models/mobilenet_v2/model.json`,
`public/models/mobilenet_v2/group1-shard1of1`

These are the pre-trained MobileNetV2 weights published by the NSFWJS project,
served from this repository rather than a CDN (NSFWJS's own README recommends
self-hosting, since their hosted copy has been moved in the past). The weights
are redistributed unmodified.

- **Source:** https://github.com/infinitered/nsfwjs (`models/mobilenet_v2/`)
- **Upstream model:** https://github.com/GantMan/nsfw_model
- **License:** MIT

```
MIT License

Copyright (c) 2019 Infinite Red, Inc.
Copyright (c) 2020 The nsfw_model Developers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## Twemoji graphics

The emoji icons in the app (for example on course pages, Materials, Messages
in Ask A.I.'s answers and on class leaderboards) are Twemoji graphics, embedded as inline SVG in
`pages-src/`, `fs-src/` and `public/js/` (`averages-ask.js`, `averages-note.js`,
`averages-leaderboard-art.js`).
In messages, and in the emoji picker, they are a font made from the same graphics (Twemoji 17.0.3):
`public/vendor/twemoji-17/averages-twemoji.woff2`. The emoji names and search words beside it are from
emojibase-data 18 (Copyright 2017-2019 Miles Johnson, MIT; `LICENSE-emojibase-data.txt` in that folder).

Copyright 2019 Twitter, Inc and other contributors.
Copyright 2024 Twemoji contributors (https://github.com/jdecked/twemoji).
Licensed under CC-BY 4.0: https://creativecommons.org/licenses/by/4.0/

---

## Fredoka font

**Files:** built into each page in `fs-src/`

Fredoka Bold (Latin subset), used for the labels on the file type icons. Redistributed unmodified, from the
Fontsource package of the Google Fonts release.

- **Source:** https://github.com/hafontia/Fredoka-One, via https://fontsource.org/fonts/fredoka
- **License:** SIL Open Font License 1.1

```
Copyright 2016 The Fredoka Project Authors (https://github.com/hafontia/Fredoka-One)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

---

## JSZip and pdf.js (served by the app)

**Files:** `public/vendor/jszip-3.10.1/jszip.min.js`,
`public/vendor/pdfjs-4.10.38/pdf.min.mjs`, `public/vendor/pdfjs-4.10.38/pdf.worker.min.mjs`

Used by Course Materials ("Download Folder" zips, PDF previews). Served from this
repository since 2026-10-23 instead of cdnjs, so no code from another site runs
inside the app. The files are npm's `jszip@3.10.1` (`dist/`) and
`pdfjs-dist@4.10.38` (`build/`), unmodified (byte for byte the same as cdnjs's copies).

- **JSZip:** https://github.com/Stuk/jszip. Dual licensed, MIT or GPLv3; used under
  **MIT**. Full text: `public/vendor/jszip-3.10.1/LICENSE.md`.
- **pdf.js:** https://github.com/mozilla/pdf.js. **Apache-2.0**. Full text:
  `public/vendor/pdfjs-4.10.38/LICENSE`.

---

## pdf-lib, fontkit and Inter (the report card PDF)

**Files:** `public/vendor/pdf-lib-1.17.1/pdf-lib.min.js`, `public/vendor/pdf-lib-fontkit-1.1.1/fontkit.umd.min.js`,
`public/report/v1/Inter-Regular.ttf`, `Inter-Bold.ttf`, `Inter-ExtraBold.ttf`

Used by Fullscreen Grades' "Report card" button (`public/js/averages-report.js`, 2026-11-12) to make the
grade report PDF on the student's device. Loaded only when the button is used.

- **pdf-lib:** https://github.com/Hopding/pdf-lib. npm's `pdf-lib@1.17.1` (`dist/`), unmodified. **MIT**.
  Full text: `public/vendor/pdf-lib-1.17.1/LICENSE.md`.
- **fontkit:** https://github.com/Hopding/fontkit (pdf-lib's fork of foliojs/fontkit). npm's
  `@pdf-lib/fontkit@1.1.1` (`dist/`), unmodified. **MIT**. Full text: `public/vendor/pdf-lib-fontkit-1.1.1/LICENSE`.
- **Inter 4.0:** https://github.com/rsms/inter. Copyright 2016 The Inter Project Authors. **SIL Open Font
  License 1.1** (full text above and in `public/report/v1/OFL.txt`). Subset to Latin and converted to
  TrueType outlines for embedding in PDFs.

`public/report/v1/report-template.pdf` is our own design (the letterhead), not third-party.

---

## Tesseract.js (reading words in pictures for A.I. agents)

**Files:** `public/vendor/tesseract-7.0.0/` (`tesseract.min.js`, `worker.min.js`),
`public/vendor/tesseract-core-7.0.0/` (`tesseract-core-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm.js`,
`tesseract-core-relaxedsimd-lstm.wasm.js`), `public/vendor/tesseract-data-eng-1.0.0/eng.traineddata.gz`

Used by the A.I. agent tools (`public/js/averages-webmcp.js`, 2026-12-15): `read_file` reads the words in pictures and
scanned PDF pages on the student's device. Loaded only when an agent reads one. The browser picks one core file.

- **Tesseract.js:** https://github.com/naptha/tesseract.js. npm's `tesseract.js@7.0.0` (`dist/`), unmodified.
  **Apache-2.0**. Full text: `public/vendor/tesseract-7.0.0/LICENSE`. The bundled pieces it lists (regenerator-runtime,
  buffer, ieee754, zlib.js; MIT or BSD-3-Clause) are in `public/vendor/tesseract-7.0.0/*.LICENSE.txt`.
- **Tesseract.js-core:** https://github.com/naptha/tesseract.js-core (Tesseract OCR and Leptonica compiled to
  WebAssembly). npm's `tesseract.js-core@7.0.0`, unmodified. **Apache-2.0**. Full text: `public/vendor/tesseract-core-7.0.0/LICENSE`.
- **English language data:** npm's `@tesseract.js-data/eng@1.0.0` (**MIT**), the `4.0.0_best_int` file, unmodified,
  made from Google's tessdata_best (**Apache-2.0**). See `public/vendor/tesseract-data-eng-1.0.0/LICENSE`.

---

## A.I. search: the model, transformers.js, ONNX Runtime and the word list

**Files:** `public/vendor/transformers-4.3.2/transformers.min.js`, `public/vendor/transformers-4.3.2/ort-wasm-simd-threaded.asyncify.mjs`,
`public/vendor/averages-ai-1/constrain.mjs`, `public/vendor/averages-ai-1/safety.mjs`; and, in R2 (served at `/ai/` by
`worker/index.js`, not in this repository because of their size), `ai/models/averages-search-q4-r10/`,
`ai/models/averages-search-q8-r17/` and `ai/runtime/ort-1.31.0-dev.20260914/ort-wasm-simd-threaded.asyncify.wasm`.

Used by A.I. search (`public/js/averages-ai.js`, `public/js/averages-ai-worker.js`, 2026-11-15), which runs on the
student's device. Downloaded only when the student turns it on.

- **The model:** Averages' fine-tune of **IBM Granite 4.0 H 350M** (https://huggingface.co/ibm-granite/granite-4.0-h-350m),
  © IBM, **Apache-2.0**. Converted to ONNX in the layout of `onnx-community/granite-4.0-h-350m-ONNX`. Each model
  folder in R2 carries IBM's `LICENSE` (Apache 2.0) and a `NOTICE` saying it's built on Granite and fine-tuned for
  Averages.io. "Granite" and "IBM" are IBM's trademarks; A.I. search isn't made or endorsed by IBM.
- **transformers.js:** https://github.com/huggingface/transformers.js. npm's `@huggingface/transformers@4.3.2`
  (`dist/transformers.min.js`), unmodified. **Apache-2.0**. Full text: `public/vendor/transformers-4.3.2/LICENSE`.
- **ONNX Runtime Web:** https://github.com/microsoft/onnxruntime. npm's `onnxruntime-web@1.31.0-dev.20260914-8d85527a0`
  (`dist/ort-wasm-simd-threaded.asyncify.mjs` and `.wasm`), unmodified. © Microsoft, **MIT**. Full text:
  `public/vendor/transformers-4.3.2/LICENSE-onnxruntime`.
- **Explicit-word list** (`safety_words.json` in each model folder, used by `safety.mjs`): built from the List of
  Dirty, Naughty, Obscene, and Otherwise Bad Words (LDNOOBW, https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words)
  via the `naughty-words` npm package, minus our allowlist. **CC-BY-4.0**.
- `constrain.mjs` and `safety.mjs` are our own (written for the model's training), under this project's license.
- The A.I. mascot ("A buddy", `public/brand/ai-mascot.svg`) is our own.

---

## Ask A.I.

Ask A.I. (`public/js/averages-ask.js`, 2026-12) runs on our server, not in the app: the A.I. models it uses (IBM
Granite 4.0 H Micro, Apache-2.0, and BGE-M3, MIT) run on Cloudflare Workers AI and are credited in the API's
`THIRD-PARTY-NOTICES.md`. The app redistributes none of their files.

---

## Runtime dependencies

These are installed from npm at build time rather than committed here, so their
license texts ship inside `node_modules/`. Listed for reference:

| Package | License |
|---|---|
| `next` | MIT |
| `react`, `react-dom` | MIT |
| `nsfwjs` | MIT |
| `@tensorflow/tfjs` | Apache-2.0 |

---

## Not covered by this project's license

The Averages.io name, logo and visual identity are not licensed for
reuse. See the LICENSE file for what the code itself permits.

Averages.io is an independent project and is not affiliated with, endorsed by,
or sponsored by PowerSchool. Schoology and PowerSchool are trademarks of
PowerSchool Holdings, Inc.
