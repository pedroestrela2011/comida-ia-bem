# Architecture rules

- Keep the disabled-Journey notice shared by the Achievements and Daily Score pages, reading the profile preference without awarding XP or changing settings, so both pages present the same read-only status.
- Use a shared plan catalog for all plan-selection and pricing displays, preserving billing identifiers, so signup, public pages and settings cannot drift apart.
- Keep local password validation and auth-error explanations in one shared module used by every create/reset/change-password form; let hosted authentication enforce its essential protections without presenting composition as mandatory.
- Export adapted-diet shopping PDFs from the displayed shopping list and its original checkbox keys, scaling by the selected portion multiplier and preserving missing quantities explicitly, so downloads match the screen without inventing nutrition data.
- Enforce the monthly menu-creation limit server-side in the menu-generation function, recording a creation only after a valid menu is produced, so create and recreate share one counter and failures never consume it.

- Daily actions/scores are written only via the register_daily_action RPC with server-fixed points and a server-confirmed activity receipt, so clients cannot inflate scores or streaks.
- Only the sync-achievements function writes user_achievements; self-reported food tracking remains informational and never grants XP or achievements.
- Client-generated PDF downloads may count toward plan limits and weekly history, but never create activity receipts, XP or achievements, because the client cannot prove a completed download.
- AI functions forward client chat history only as quoted user-role context (_shared/conversation.ts), never as assistant turns, to prevent spoofed model replies.
- Recipe help chat (recipe-assistant function) is open to all plans and capped at 10 questions per user per recipe, with a server-side monthly total ceiling; its key uses the normalized recipe name so editing preparation details cannot reset the per-recipe limit.

- Share Stripe billing identifiers between the frontend catalog and payment functions; accept only current checkout prices while recognizing legacy products to preserve existing subscriptions.

- Require an administrator-approved age_verifications row, reviewed by someone other than the account holder, before trial, checkout or health-data access; signup birth dates are pending declarations, never proof.
- Open Stripe checkout/portal URLs only via src/lib/open-external.ts (new tab, top-frame fallback), because Stripe refuses to render inside the preview iframe and shows a blank screen.
