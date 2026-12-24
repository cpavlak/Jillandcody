# Jill & Cody Reviews

The real site for jillandcody.com. Every review is its own page, and the site rebuilds itself whenever a review is added.

## What is in here

- `content/movies`, `content/restaurants`, `content/cruises`: one small file per review. The 18 files starting with `sample-` are placeholders. Delete them once you have real reviews.
- `public/`: pictures, the stylesheet and the admin page. Uploaded photos land in `public/uploads`.
- `build.js`: turns the review files into the finished site in `dist/`. It needs nothing installed beyond Node.
- `.pages.yml`: defines the "add a review" forms. `review-form-settings-copy.txt` is a visible copy of the same file in case the hidden one does not upload.
- `site.json`: the site name, address and description.

## One-time setup

1. **GitHub** (stores the files). Create a free account at github.com, then a new **private** repository named `jillandcody`. On the empty repository page choose "uploading an existing file" and drag in everything from this folder. Afterwards check that `.pages.yml` is listed. If it is missing, you will paste it in at step 4.
2. **Cloudflare Pages** (hosts the site). Create a free account at cloudflare.com. Go to Workers & Pages, create a Pages project, connect it to GitHub and pick the `jillandcody` repository. Build command: `node build.js`. Build output directory: `dist`. Save and deploy. You get a test address ending in `.pages.dev`.
3. **Domain.** In the Pages project open Custom domains, add `jillandcody.com`, and follow the instructions Cloudflare shows for GoDaddy. Check first whether anything else uses this domain (a current site, or email), because this step redirects it.
4. **The editor.** Go to app.pagescms.org, sign in with GitHub and open the `jillandcody` repository. If the forms do not appear, open Configuration and paste in the contents of `review-form-settings-copy.txt`. Under Collaborators, invite Jill by email. She does not need a GitHub account.
5. **Google.** Add the site at search.google.com/search-console and submit `https://jillandcody.com/sitemap.xml`.

## Adding a review

Open the editor (jillandcody.com/admin links to it), choose Movies, Restaurants or Cruises, press "Add an entry", fill in the form, upload a photo and save. The site updates about a minute later.

- The review date decides which year it is filed under.
- Scores are 1 to 10, and can have one decimal place (9.9 shows as 9.9). The JC score is the average of the two final scores.
- "Agreed" means the final scores are within 2 points. Anything wider is a "Split".
- Sample reviews are hidden from Google. Real ones are listed in the sitemap automatically.

## Videos in a review's gallery

A gallery entry ending in `.mp4` is shown as a video. House rules:

- Publish videos at **1080p** (1080 pixels on the short side), H.264 video with AAC sound, so every phone and browser can play them.
- If the clip we were given is smaller than 1080p (for example 720p), keep it at its own size. Do not upscale.
- Keep each clip under about **45 seconds**: Cloudflare refuses any single file over 25 MiB.
- Save a still frame as a `.jpg` with the same name next to the video; the gallery shows it until the video is played.
