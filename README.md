This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

### Set up Garage S3

Follow the steps on [Garage S3 Setup Guide](docs/Garage%20S3%20Setup%20Guide.md) to set up Garage S3 for this project.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Troubleshoot enviroment file problem

if active terminal wrong S3_ENDPOINT value ex. S3_ENDPOINT=http://s3ninja:9000/s3.
It might be hardcoded in Process scope (not User/Machine), i.e. session bound.
Then that value is used by the app when you run the dev server.

### Do this in the terminal before starting the app:

```bash
Remove-Item Env:MYSQL_DATABASE

Remove-Item Env:S3_ACCESS_KEY
Remove-Item Env:S3_SECRET_KEY
Remove-Item Env:S3_REGION
Remove-Item Env:S3_BUCKET_NAME
Remove-Item Env:S3_ENDPOINT
Remove-Item Env:DATABASE_URL

$env:S3_ENDPOINT
$env:MYSQL_DATABASE
$env:DATABASE_URL
```
