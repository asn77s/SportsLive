# SportsLive

**Live website:** [https://sports-live-ten.vercel.app/](https://sports-live-ten.vercel.app/)

Adrian Nogueira · solo class project

SportsLive opens on a multi-sport Home tab. Scores shows date-specific ESPN fixtures for five European soccer leagues, the NBA, NFL and UFC. Boxing uses the WBC event calendar and its local dates. ESPN game times are Eastern and UFC times refer to the card. Filter by league, live status, broadcast or team. Date arrows and the calendar support future dates.

The weekly feature searches upcoming fixtures involving an editorial shortlist of prominent clubs and franchises, preferring two shortlisted teams and the current week. It advances past kickoff and uses a team-related ESPN photo, roster portrait or team crests depending on availability. News retains the labeled demonstration stories.

## Run locally

Install Node.js 22 or newer. From the repository folder run:

```sh
npm install
npm start
```

Open http://localhost:3000. Open Scores, choose a date and select a league. Server entry point: server.js. The earlier app.py is the original Flask welcome screen.

## Deployment

Import this GitHub repository into a personal Vercel Hobby project, select Express and use the repository root. The production site is https://sports-live-ten.vercel.app/.
