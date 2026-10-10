# SINAG mobile UI final plan

Final scope revision: 2026-10-10. Planning only; this revision does not change Expo application code or the database.

## Authoritative baseline

The current student **Shop, Ranks, Profile and login** implementations are the design baseline. Keep their composition, colors, backgrounds, typography character, artwork, banners, frames, avatars and gamified identity. Improve the current UI directly.

The protected entries in the HTML gallery were simplified approximations. They are **superseded as implementation designs**, including their generic loading/error/empty variants. They explain workflow coverage but cannot authorize replacing the actual screens. Learning and teacher concepts remain the direction for their respective screens.

This supersedes earlier wording that suggests replacing these screens with a simplified catalog, podium, minimal profile, generic login, common cream header or common cream state page.

## Keep versus polish

| Screen | Keep the current UI | Allowed polish |
| --- | --- | --- |
| Student Shop | Illustrated stall/frame, orange/gold palette, shelves, categories, cosmetic thumbnails, XP balance, ownership/affordability states, preview and purchase flow. | Align category/paging/buy controls, improve labels and effective touch targets, reserve navigation space, fix clipping and preview scrolling. Preserve asset aspect ratios and shelf composition. |
| Student Ranks | Original illustrated frame, burgundy header, ribbon, ranking presentation, class/school choices, avatars/frames and colors. Keep the separate class-ranking route too. | Align rows, rank/name/XP columns and filters; handle long names and text scaling; keep the last row clear of navigation. Do not substitute the gallery podium for the current tab screen. |
| Student Profile | Dark theme, banner placement, intentional avatar/frame overlap, name/level, biography, achievements/account sections and owned cosmetic editors. | Tidy edit/avatar/frame/banner buttons, align icons/text, fix unintended clipping, improve sheet and keyboard scrolling. Retain intentional artwork overlap and current composition. |
| Student login | SINAG background/logo/glows, glass panel, warm palette, rounded inputs/button, remember-me and recovery presentation. | Improve spacing/alignment, password-toggle placement and keyboard clearance. Keep existing error treatment and composition. No tab bar on authentication. |

Keep the protected screens' button colors, borders, shapes and selected/disabled treatments. Polish padding, alignment and label fit; avoid blanket shared button or typography replacements. A compact visible control can have a larger non-overlapping touch area without becoming a giant button.

Keep thematic medals/stars drawn into original artwork. Use professional installed icons for controls, without adding emoji controls or replacing purchased cosmetic art with generic icons.

## Preserve every state

| State family | Requirement |
| --- | --- |
| Loading / refresh | Retain the existing screen shell, artwork and loading/skeleton treatment; fix positioning/clipping only. No replacement cream loading page. |
| Error / unavailable / empty | Use the current palette and container language. Keep real reasons and recovery actions clear. No fabricated data or generic gallery page replacing the original composition. |
| Selected / owned / equipped | Preserve selection, ownership and equipped-item distinctions, with original banners/frames/avatars. Polish alignment and legibility only. |
| Disabled / unaffordable / unavailable balance | Keep the distinction and disabled behavior. Do not enable purchases, treat an unavailable balance as zero, or spend pending XP. |
| Submitting / buying / success | Keep busy/retry/confirmation tied to real server responses and prevent duplicate actions. Preserve purchase, equip and login behavior. |
| Dialogs / cosmetic sheets | Retain the parent screen's theme and content. Fix geometry, padding, scrolling, focus and button placement. Shared behavior must support the original visual variant rather than enforce a replacement theme. |

## Navigation and shared layout

Keep all six labels: **Home, Library, Skill Tree, Ranks, Profile, Shop**. The current navigator already uses professional Feather icons; keep the familiar cream/gold/burgundy colors and rounded character. Reduce excessive padding, shadows and active-marker size where needed.

Give navigation and OS safe areas explicit space in normal layout flow. Content must stop above the bar without guessed/duplicated bottom gaps. Measure all six labels on small phones and enlarged text before fixing the final compact height; labels stay readable and the bar can grow.

Quest/reading/forms have their own action area without an extra student tab bar. Keyboard handling keeps inputs and primary actions reachable. Teacher class screens have one coherent header/context-navigation system without stacked permanent footers.

New colors, surfaces, headers, typography, dialogs and graphics must be **opt-in** for redesigned learning/teacher screens. Do not change root/default styles in a way that restyles protected screens or their states. Shared layout components need a preserved-appearance option before use there.

## Coding order

| Stage | Work | Completion gate |
| --- | --- | --- |
| UI-0: baseline and layout | Capture protected screens/states and original assets/styles; repair student navigation, safe areas and keyboard/action-space ownership. | Current identity preserved; no covered last rows, stacked bars, overlapping targets or blocked form actions. |
| UI-1: protected-screen polish | Only the permitted Shop/Rank/Profile/login button, spacing, alignment and clipping fixes, including cosmetic sheets and current states. | Original colors/composition/artwork/banners/frames remain. Purchase, equip, ranking and login behave as before. |
| UI-2: student learning navigation | Approved Home/Library/Skill Tree/module direction, real trimester/release metadata and all five curriculum item types. | Every route remains reachable; actual lock/release states shown; no fabricated curriculum or term status. |
| UI-3: answering and reports | Intro/resume, MCQ/typed/diagram answers, hint, scratchpad, reading, results, review, targeted practice and saved work. | Server deadlines, evidence policy, attempt identity and offline reconciliation preserved; pending/errors never look graded or rewarded. |
| UI-4: teacher mobile workspace | Classes/roster/invite, authoring, AI quiz/lesson generation, review/edit/history, library, assignment, insights, remediation and access rules; include embedded teacher routes. | Traceable drafts; approval/publication/assignment/release separate; long forms and lists usable. |
| UI-5: utilities and restrained motion | Recovery/change-password, join-class, remaining account sheets, opt-in graphics and finite learning/teacher animations. | Protected appearances intact; reduced motion static/immediate; decoration never covers content. |
| UI-6: acceptance | Every route/relevant state, followed by native-device checks. | No protected-screen visual regression; layout, accessibility, connectivity and behavior verified or explicitly recorded pending. |

The 40-route inventory and 86 screen/sheet catalog remain the coverage checklist. They do not make a protected schematic an approved replacement UI.

## Validation

Compare before/after protected screens using the same dimensions and equivalent synthetic data: ready/loading/error/empty; selected/owned/equipped; disabled/buying; preview/edit sheets; login errors and keyboard-open cases. Check portrait/landscape, narrow/wider phones, increased text size, long names, screen-reader labels/focus and OS navigation insets. Record native device checks separately from browser preview checks.

After app changes, run appropriate student/teacher TypeScript checks and existing behavior tests. Include purchase/equip, ranking scope, authentication/recovery, timer resume, pending/rejected answers, account isolation and generation/review/assignment flows. Expo web exports support build validation but do not prove native keyboard/safe-area behavior.

Acceptance: a **neater version of the current protected UI**, plus the approved learning/teacher redesign. Visual polish does not change grading, rewards, permissions, inventory, storage or account policies.
