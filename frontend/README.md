# Margin blog frontend

## Run locally

1. Run `npm ci` from this directory.
2. Set `VITE_API_URL` to the backend API root (for example, `http://localhost:5000/api`).
3. Run `npm run dev`.

The backend must allow requests from the frontend origin. For GitHub Pages, add a repository Actions variable named `VITE_API_URL` with the public backend API root.

## GitHub Pages

The deployment workflow builds this directory and deploys `dist`. Set the Pages build source to **GitHub Actions** in the repository's Pages settings.
