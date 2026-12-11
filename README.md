# MaRiO project page

Source for the project page of **MaRiO: Multi-agent Collaborative Reasoning via
Shared Observations in MLLMs** (NeurIPS 2026, Datasets & Benchmarks Track).

- Site: https://omarftt.github.io/MaRiO-page/
- Dataset: https://huggingface.co/datasets/mariobench2026/MaRiO

## Running it locally

The page is static, but it has to be served over HTTP. The example explorer
loads its questions with `fetch`, which browsers block on `file://` URLs.

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Layout

```
index.html
static/
  css/     mario.css and mario-interactive.css are the custom stylesheets;
           the rest come with the template
  js/      mario.js builds the example explorer and the teaser quiz,
           results.js the result charts and tables,
           augment.js and viewer3d.js the 3D view augmentation
  data/    examples.json, the questions the explorer shows;
           results.json, the paper's numbers;
           scenes.json and example_scenes.json, the 3D scenes
  images/  figures/ and tables/ are cropped from the paper at 600 dpi,
           tasks/ holds the agent views used by the explorer
  media/   one folder per scene: agent views, point cloud and ViewCrafter videos
```

Tables 1 to 4 are rebuilt in HTML from the paper's LaTeX source, and their
numbers were checked against the PDF. If the data can't load, Table 2 and the
augmentation table fall back to the images from the paper. Figures are images
cropped from the paper.

The 3D views load three.js r128 from a CDN, so they need an internet connection.

The explorer shows ten benchmark questions together with the answers four
models actually gave. Five questions use real-world scenes and five use
simulated ones, covering both halves of the dataset.

## Credits

Built on the [Academic Project Page Template](https://github.com/eliahuhorwitz/Academic-project-page-template),
adapted from [Nerfies](https://nerfies.github.io).

Site content is CC BY-SA 4.0. The MaRiO dataset is CC BY-NC 4.0.
