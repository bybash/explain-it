# What changes on a cache hit?

<a href="https://app.explain-it.dev/#/make?explain=fZJNTgMxDIX3OcUTLACpLftZIPUHUCWECuoF0tTtRJ1OWtsDqsSaA3BEToIyk-kPVCyTPL_Pfo56LShDH866nLD2IkbUssJZnmcoQ0nG2TWxzSDqi8KYYeGp1AzWaWDTn4wzCPGbd2SG0SXD3KqdWSEzGhwdUiG6d6iLHu-nuN1wWPiCDGBnodIMS9JJc3ddCfF4Hrnsy-UNvj-_kN6MuUSye6VtRaJYBN6_djHNCa4RcCMQWCRazwAXRworK4HmVM9BXFsdxBcGkDy8J2Andm-A_6Zp-MnN5eSSf51yTX_wLNo5hv6RHbjxaBA5EZdCfgphVW3aUev1eQGtN7qrCWO9iiPHlXYg4Ri1rYg9Nax2PQfcaGAAZ4siVNrChvvvgQ88hzYb5MTUQ19Wp16HZuMPeKmId6nRVoKFL-dNB7-XspcwacXlqSh2ORrsUz-78CXpeec0vlBEe8XMuhW0iaaprf3bnNM_bxk_">
<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="scene-dark-still.svg">
  <source media="(prefers-reduced-motion: reduce)" srcset="scene-light-still.svg">
  <source media="(prefers-color-scheme: dark)" srcset="scene-dark.svg">
  <img alt="The API checks the cache, queries the database and sends the profile back to the client. Open the interactive example in Studio." src="scene-light.svg">
</picture>
</a>

The [three-node starter](starter.explain) stops when the cache misses.
In the [full script](profile.explain), the line `API -> DB: Query` sends
the request to the database. What would the client see if the cache
already had a copy?

1. [Open the example in Studio][demo]. Click the `GET /profile` arrow to see
   what `getProfile` takes and returns. Close the detail panel and press Play.
2. Choose **Make it mine**. In the editor, open **Script** and **Whole script**.
3. Change the title to `A cache hit` and remove the `DB: database` declaration.
   Replace the third and fourth beats with the one below. Keep the final
   beat that sends the profile back to the client.

```text
- The cache has the profile.
  "The cache already has a copy, so we can skip the database."
  callout Cache: Cache hit | Return the saved profile.
  Cache -> API: Profile
```

Play it again. You should see four steps. The client still gets a profile,
and the API never calls the database. Compare your script with
[cache-hit.explain](cache-hit.explain).

## Try it locally

Download [profile.explain](profile.explain) with GitHub’s **Download raw file**
button. In the folder where you saved it, run these commands with Node 24.

```sh
npx -y @bybash/explain-it import profile.explain
npx -y @bybash/explain-it
```

Open [the local app](http://127.0.0.1:3975) to see your project.
To try this with a real endpoint, [connect your coding agent](../../README.md#use-it-from-your-ide)
and ask it to trace a request in your repository. Check its arrows against the
code before sharing.

[demo]: https://app.explain-it.dev/#/make?explain=fZJNTgMxDIX3OcUTLACpLftZIPUHUCWECuoF0tTtRJ1OWtsDqsSaA3BEToIyk-kPVCyTPL_Pfo56LShDH866nLD2IkbUssJZnmcoQ0nG2TWxzSDqi8KYYeGp1AzWaWDTn4wzCPGbd2SG0SXD3KqdWSEzGhwdUiG6d6iLHu-nuN1wWPiCDGBnodIMS9JJc3ddCfF4Hrnsy-UNvj-_kN6MuUSye6VtRaJYBN6_djHNCa4RcCMQWCRazwAXRworK4HmVM9BXFsdxBcGkDy8J2Andm-A_6Zp-MnN5eSSf51yTX_wLNo5hv6RHbjxaBA5EZdCfgphVW3aUev1eQGtN7qrCWO9iiPHlXYg4Ri1rYg9Nax2PQfcaGAAZ4siVNrChvvvgQ88hzYb5MTUQ19Wp16HZuMPeKmId6nRVoKFL-dNB7-XspcwacXlqSh2ORrsUz-78CXpeec0vlBEe8XMuhW0iaaprf3bnNM_bxk_
