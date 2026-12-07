# Midtown hero demo

Owner-requested stock demo, December 7, 2026. This is not footage of Kitchen Master.

- Source: [Burning Sushi Using Blow Torch](https://www.pexels.com/video/burning-sushi-using-blow-torch-8901902/)
- Creator: Ivan S, Pexels.
- License: [Pexels License](https://www.pexels.com/license/), checked December 7, 2026. Free website use and modification; attribution optional. Do not imply endorsement by people or brands in the footage.
- Edit: seconds 8–18; 1280×720 H.264 MP4, no audio, web fast-start.
- Import: `applyMidtownHeroVideo` uploads into the configured Strapi Media Library provider and assigns only Midtown's `heroVideo` relation on the draft and published records. It leaves existing videos, fallback images, other fields, and other locations intact.
- A one-time marker prevents replacement after subsequent owner edits or removal. Replace or clear Hero Video in Strapi and publish normally.
