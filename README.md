# Genesis AI

Bhai ik app bno self growing ai jo khud thinking kry or khud structure bna dy world m All ai sy ziyada information ho learning kr k khud add kr saky ager user kahy k mujy domain bna do frn bna dy agr koi app ka kahy frn bna dy

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://grow-think-build-ai.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/c89b8eaa-c367-4fa0-8890-1c20199b1274).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## NO QUIT AI self-update (review only)

NO QUIT AI apne source repo me feature changes propose kar sakta hai, magar sirf safe review flow ke through:

1. GitHub Connect me apna repo designate karein (owner-only).
2. Chat / GitHub Connect me feature request likhein → **Analyze & Prepare Changes**.
3. App sirf immutable **Before/After** preview save karta hai (max 12 files). Kuch bhi GitHub par nahi jata.
4. Review ke baad owner **Approve & Push New Branch** click karta hai. Sirf `noquit-ai/update-<uuid>` jaisi nayi branch banti hai — `main` unchanged rehta hai.
5. `main` merge ke liye alag explicit approval zaroori hai; model ka "yes" kabhi push/merge authorize nahi karta.
6. Preview 1 ghante me expire hota hai; base SHA badla ho to fresh preview lena hoga.

Detailed workflow: [`docs/self-update.md`](docs/self-update.md).
