# Seasons

Live mode → Close Game Awards → Finalize year saves an immutable room snapshot of every current card and its shared score. Anyone with the room invitation can confirm. Device-only unsynced changes are not included. The next season opens 24 hours before the configured official start. An unconfirmed date stays locked.

After verifying the official date, set it in Supabase SQL Editor using a timestamp with an explicit UTC offset:

```sql
-- Replace the placeholder with the published timestamp before running.
insert into bingo_private.season_schedule(year,starts_at) values (2027,'<official timestamp with timezone>'::timestamptz)
on conflict(year) do update set starts_at=excluded.starts_at;
```

Existing self-hosts: apply the season migration after the live-score migrations, then redeploy awards-bingo and publish the frontend. Earlier years remain available from the results year selector.
