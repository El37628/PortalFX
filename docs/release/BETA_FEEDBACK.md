# Small beta and voluntary feedback

Distribution has not started. First complete the remaining Phase 6 physical/public-site checks and owner release sign-off. Begin with a small, invited group and a recorded ZIP hash; a restricted store beta can be selected later by the publisher.

Give each tester the installation guide, privacy policy, permission matrix and known issues. Ask them to record the beta/Chrome versions, OS, GPU, display scale, quality tier and the explicit action used. Start with the synthetic localhost fixtures before representative public pages.

Collect feedback only when a tester chooses to send it through the owner's support channel or GitHub issue template. The extension has no telemetry endpoint. Prefer synthetic reproductions and numeric local diagnostics; never request private screenshots, credentials or browsing history. Voluntarily submitted messages are handled by the selected support platform, not by an extension upload service.

Triage navigation/capture-identity/privacy/cleanup faults first and stop distribution if they can expose pixels or strand navigation. Then triage installation/migration and accessibility failures, visual defects, and measured performance. Changes to defaults require their own evidence and regression pass; do not silently raise budgets or permissions in response to feedback.

Record audience, invitation date, artifact hash, feedback received, disposition and any follow-up build in the release checklist. No tester invitations or messages have been sent by this implementation task.
