# Veera Varma Bommagani · Engineering Portfolio

A personal portfolio featuring LabelIQ, competitive programming milestones, technical skills, education, and contact details. The scroll sequence travels from a black hole through the Mandelbrot set and a Newton fractal to illustrations of transformer attention. The black-hole and Mandelbrot zooms run on phones, tablets, and desktop. The site includes a motion toggle, keyboard navigation, and still artwork for reduced-motion viewing.

## Local preview

Open `index.html` in a browser. To preview over HTTP, run this command from the repository root and visit [the local preview](http://127.0.0.1:8765/).

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

## Source files

- `index.html` contains the portfolio content and links.
- `style.css` controls typography, layout, and responsive artwork.
- `script.js` manages navigation, motion preferences, and scroll-driven reveals.
- `hero-model.js` handles interaction with the opening artwork.
- `assets/` contains the images, badges, icons, font, fractal renderer, and scroll effects.
- `vendor/` contains local copies of GSAP and ScrollTrigger.

## Credits

Badge artwork comes from LeetCode. [LeetCode profile](https://leetcode.com/u/Veeravarma16/) · [200 Days Badge artwork](https://assets.leetcode.com/static_assets/others/200_1080_1080.png)

Brand marks belong to their respective owners. The Generative AI and System Design icons were drawn for this portfolio. [Simple Icons 11.15.0](https://github.com/simple-icons/simple-icons/tree/11.15.0)

Barlow Semi Condensed is bundled with its [SIL Open Font License](assets/fonts/Barlow-OFL.txt).

GSAP and ScrollTrigger 3.13.0 retain their distribution notices. [GSAP Standard License](https://gsap.com/standard-license/)
