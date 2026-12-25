<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- The sale page reads its registration price from the shared payment configuration so checkout and promotional offers stay consistent.
- Keep webinar schedule and countdown calculations in a shared timezone-explicit configuration; initialize the ticking clock after hydration to avoid server/client mismatches.
- Use the shared schedule component's compact variant for the hero, keeping other schedule instances unchanged so all countdowns share the same target.
- Admin registration reads, reviews and private screenshots use the authenticated browser client with database-enforced admin policies; profile data is self-scoped and never grants roles.
- Checkout submissions and payment screenshot uploads run through a validated server function so no public client upload policy is exposed on storage.
- Keep hero text before its full-ratio image in DOM order, with the separate registration section after Why Attend, so the homepage reads hero, Why Attend, registration, then the remaining sections.

- Store first-step checkout details in registration_leads, with server-verified hashed capability credentials; link payments to the lead and merge out completed leads in admin so visitors cannot access others’ details and each checkout submission appears once.
