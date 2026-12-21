# hello-world
first project
this is a nw comment 

## My Listings Database

`index.html` is a personal listings database with a live YouGotListings widget.

### Daily availability sync
Every morning (around 6:17 AM Eastern) the **Daily listings sync** GitHub Action pulls your current listings from the
YouGotListings API into `data/listings.json`. When the page opens it uses that file to update the availability date,
price, beds, baths and status of each matching record in your database. A record that was a YouGotListings listing
but is no longer in the feed is marked **Off market**. The **Available Now** tab shows today's full list.

Setup (one time):
1. Get your API key from YouGotListings (account settings or YGL support).
2. In GitHub: **Settings → Secrets and variables → Actions → New repository secret**, name `YGL_API_KEY`, and paste the key.
3. **Settings → Pages**: deploy from the `main` branch so the page can read `data/listings.json`.
4. **Actions → Daily listings sync → Run workflow** to run the first sync right away.
