# How to Publish App - Ant Jump Free4Talk External App

This document explains the hosting requirements and how to submit your app for publication.

## Required Files

### Essential Files

These files must be present in your GitHub repository:

- **`index.html`** - Main application entry point
  - Must be at the root of your repository or specified app path
  - Must include the Free4Talk script and your main application code
  - Example structure:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, user-scalable=no, viewport-fit=cover"
    />
    <title>Ant Jump</title>
    <link
      rel="icon"
      href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🦗</text></svg>"
    />
    <script src="/assets/free4talk.js"></script>
    <script src="/assets/main.js"></script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- **`icon.png`** - 48×48 pixel PNG icon
  - Must exist in the `public/` directory
  - Used for the app listing in Free4Talk
  - Recommended: use a meaningful icon representing your app

## Hosting Requirements

### GitHub Repository

- Repository must be **public**
- GitHub Pages must be enabled
- App must be accessible via: `https://username.github.io/repo/path/`

### App Path

- The `index.html` must be at the specified app path
- Common paths: `/`, `/app/`, `/game/`
- Do not rename or move the app directory after publication

### Configuration

Your repository should have the following structure:

```
your-repo/
├── index.html          # Required - app entry point
├── icon.png            # Required - 48x48 PNG icon
├── public/
│   ├── assets/
│   │   ├── free4talk.js
│   │   └── main.js
│   └── favicon.svg
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── components/
│   └── utils/
├── vite.config.ts
├── eslint.config.js
├── tsconfig.json
└── package.json
```

## Publishing Request

### Email Submission

Send email to: **free4talk.help@gmail.com**

```
Subject: Request to Publish an External App on Free4Talk

App Name: Ant Jump
App Description: A React-based arcade game where an ant climbs platforms.
GitHub Username: your-username
GitHub Repository: your-repo
App Path: /
Contact Email: developer@example.com
```

### Information Required

- **App Name**: Display name for your app
- **App Description**: Brief description of your app (max 200 characters)
- **GitHub Username**: Your GitHub username
- **GitHub Repository**: Repository name (e.g., `ant-jump`)
- **App Path**: Path within repo where `index.html` lives (usually `/`)
- **Contact Email**: Your developer contact email

### Publishing Review Process

1. Free4Talk team reviews your submission
2. They verify all required files are present
3. They check content policy compliance
4. They validate the Integration Protocol implementation
5. They test the app in a Free4Talk room
6. You receive approval or feedback for improvements

## Content Policy

### ✅ Allowed

- Free and non-commercial apps
- No advertisements or monetization
- No personal information collection
- Follow the Integration Protocol
- No prohibited authentication systems
- No negative performance impact on Free4Talk

### ❌ Not Allowed

- Apps with advertisements or monetization
- Apps that collect personal information
- Apps with prohibited authentication systems
- Apps that perform poorly and impact Free4Talk
- Commercial or paid apps

## Important Notes

### After Publication

- Keep your GitHub repository public
- Do not rename or move the app directory
- Do not remove `index.html` or `icon.png`
- Contact Free4Talk if you need to change repository or app path

### Maintenance

- Update your app regularly to fix bugs
- Respond to user feedback
- Keep the app compatible with Free4Talk protocol updates
- Monitor your app's performance in Free4Talk rooms

### Support

- If you encounter issues during publication, contact: free4talk.help@gmail.com
- For technical questions, refer to the [Integration Protocol](./Integration-Protocol.md)
- For before-you-start requirements, refer to [Before-You-Start.md](./Before-You-Start.md)

## Local Testing Before Publishing

Before submitting for publication, ensure:

1. ✅ App loads correctly at `http://localhost:5173/`
2. ✅ Free4Talk initialization works (`free4talk:ready` event)
3. ✅ Participant info receives (`free4talk:me` event)
4. ✅ Display mode handling works (mute/unmute)
5. ✅ Message sending/receiving works via TCP/UDP
6. ✅ Profile iframes render correctly
7. ✅ All required files are present (`index.html`, `icon.png`)
8. ✅ GitHub Pages builds successfully
9. ✅ No console errors when running in Free4Talk iframe
10. ✅ Content policy compliance verified
