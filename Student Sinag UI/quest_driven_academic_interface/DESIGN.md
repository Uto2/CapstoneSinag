---
name: Quest-Driven Academic Interface
colors:
  surface: '#f6f9ff'
  surface-dim: '#d5dae1'
  surface-bright: '#f6f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4fb'
  surface-container: '#e9eef5'
  surface-container-high: '#e4e9f0'
  surface-container-highest: '#dee3ea'
  on-surface: '#171c21'
  on-surface-variant: '#3f4753'
  inverse-surface: '#2b3136'
  inverse-on-surface: '#ecf1f8'
  outline: '#707884'
  outline-variant: '#bfc7d5'
  surface-tint: '#0061a5'
  primary: '#0061a5'
  on-primary: '#ffffff'
  primary-container: '#0099ff'
  on-primary-container: '#002f54'
  inverse-primary: '#9fcaff'
  secondary: '#415f8e'
  on-secondary: '#ffffff'
  secondary-container: '#adcaff'
  on-secondary-container: '#375583'
  tertiary: '#a04100'
  on-tertiary: '#ffffff'
  tertiary-container: '#f96800'
  on-tertiary-container: '#521d00'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d2e4ff'
  primary-fixed-dim: '#9fcaff'
  on-primary-fixed: '#001d36'
  on-primary-fixed-variant: '#00497e'
  secondary-fixed: '#d6e3ff'
  secondary-fixed-dim: '#aac8fc'
  on-secondary-fixed: '#001b3c'
  on-secondary-fixed-variant: '#284774'
  tertiary-fixed: '#ffdbcc'
  tertiary-fixed-dim: '#ffb693'
  on-tertiary-fixed: '#351000'
  on-tertiary-fixed-variant: '#7a3000'
  background: '#f6f9ff'
  on-background: '#171c21'
  surface-variant: '#dee3ea'
typography:
  headline-lg:
    fontFamily: Nunito Sans
    fontSize: 32px
    fontWeight: '900'
    lineHeight: '1.2'
    letterSpacing: 0.05em
  headline-md:
    fontFamily: Nunito Sans
    fontSize: 24px
    fontWeight: '800'
    lineHeight: '1.2'
    letterSpacing: 0.02em
  headline-sm:
    fontFamily: Nunito Sans
    fontSize: 18px
    fontWeight: '800'
    lineHeight: '1.2'
  body-lg:
    fontFamily: Nunito Sans
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Nunito Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.5'
  label-lg:
    fontFamily: Nunito Sans
    fontSize: 14px
    fontWeight: '700'
    lineHeight: '1.2'
  label-md:
    fontFamily: Nunito Sans
    fontSize: 12px
    fontWeight: '600'
    lineHeight: '1.2'
  headline-lg-mobile:
    fontFamily: Nunito Sans
    fontSize: 24px
    fontWeight: '900'
    lineHeight: '1.2'
rounded:
  sm: 0.5rem
  DEFAULT: 1rem
  md: 1.5rem
  lg: 2rem
  xl: 3rem
  full: 9999px
spacing:
  unit: 8px
  container-padding: 24px
  gutter: 16px
  card-gap: 20px
  section-margin: 40px
---

## Brand & Style

The design system is engineered for a high-end, gamified educational experience targeting Junior High School students. The brand personality bridges the gap between a rigorous academic tool and an immersive mobile adventure game. It evokes a sense of progress, achievement, and discovery.

The aesthetic follows a **Tactile / Glassmorphic** hybrid style. Elements feel physical and "tappable," utilizing soft gradients, inner glows, and depth-inducing shadows to mimic modern mobile game interfaces. While playful, the design maintains a "Premium" feel through generous whitespace and sophisticated color transitions, ensuring that the Math curriculum remains the focal point without overwhelming the learner.

Key visual pillars:
- **Luminance:** Active quest items and buttons use glowing outer shadows to signal interactivity.
- **Progression:** Visual states transition from "Locked" (muted/flat) to "Active" (vibrant/glowing) to "Completed" (deep/authoritative).
- **Gamified Sophistication:** Avoiding "childish" tropes in favor of "Gen-Z" gaming aesthetics—clean lines, bold headers, and high-quality iconography.

## Colors

The color palette is functional and narrative-driven. 
- **Primary Blue (#0099FF):** Used for "Mana" or active energy. This is the color of the current lesson, primary actions, and "in-progress" states.
- **Deep Navy (#0B305C):** Represents "Mastery." Used for global navigation, headers, and completed curriculum modules to provide a sense of grounded accomplishment.
- **Accent Orange (#FF6B00):** Used for "Urgency/Alerts." This highlights streaks, XP bonuses, and interactive challenges.
- **Locked Grey (#E0E5EC):** De-prioritizes unavailable content, creating a visual "fog of war" that clears as the student progresses.
- **Environment Backgrounds:** Surfaces vary between Land (#E5F2E5) and Water (#F0F8FF) to denote different thematic chapters of the Math curriculum (e.g., Algebra vs. Geometry).

## Typography

The system uses **Nunito Sans** for its rounded, approachable terminals that reduce academic anxiety while maintaining high legibility for complex mathematical symbols.

- **Headlines:** Must always be Bold or Black weight and All-Caps. This creates a "Quest Header" feel similar to high-end RPGs.
- **Body:** Standardized for readability. In mathematical contexts (Algebraic expressions), use slightly increased letter spacing to ensure superscripts and subscripts are clear.
- **Labels:** Used for metadata like "XP Earned" or "Estimated Time." These should be punchy and often paired with icons.

## Layout & Spacing

This design system uses a **Fluid Grid** model with a "Safe Zone" philosophy. Elements are grouped into "Quest Cards" or "Learning Nodes."

- **Mobile:** Single column layout with 24px side margins. Interactive nodes are large (minimum 64px height) to accommodate thumb-driven navigation.
- **Tablet/Desktop:** A 12-column grid. Content is centered with a max-width of 1200px. Mathematical formulas should be centered within their parent containers with generous vertical padding (32px+) to signify importance.
- **Vertical Rhythm:** Built on an 8px base unit. Component spacing should feel airy to prevent the UI from feeling "cramped" or "textbook-heavy."

## Elevation & Depth

Hierarchy is achieved through **Tonal Layering** and **Active Glows**:

1.  **Level 0 (Floor):** The environment background (Land/Water) with subtle topographic patterns.
2.  **Level 1 (Cards):** Soft, white or semi-transparent surfaces with a 10% opacity shadow (Blur 20px, Spread 0) to feel lifted.
3.  **Level 2 (Interactive Nodes):** Buttons and active lesson icons use an inner highlight (top edge) and a Primary Blue (#0099FF) outer glow when active.
4.  **Level 3 (Pop-ups/Modals):** High-contrast surfaces with a Backdrop Blur (12px) on the layers beneath to focus the student's attention on specific challenges or rewards.

Locked items use zero elevation—appearing flat and slightly recessed into the background.

## Shapes

The design system utilizes **Pill-shaped (Level 3)** roundedness for all primary interactive elements.

- **Primary Buttons:** Full pill shape (height/2 radius).
- **Module Cards:** `rounded-xl` (1.5rem / 24px) to maintain a soft, friendly appearance that avoids "sharp" institutional edges.
- **Input Fields:** Semi-pill roundedness to differentiate them from action buttons while remaining within the "soft" design language.
- **Progress Bars:** Fully rounded ends to mimic "energy bars" in games.

## Components

### Buttons & Inputs
- **Primary Action:** Pill-shaped, Primary Blue gradient, with a white Bold All-Caps label. On hover/active, it emits a #0099FF glow.
- **Secondary Action:** Pill-shaped, transparent background with a 2px Deep Navy border.
- **Input Fields:** Soft grey background (#E0E5EC) with a subtle inner shadow to look "sunken," transitioning to a Primary Blue border on focus.

### Learning Nodes (Cards)
- **Active Lesson:** High-white surface, thick bottom shadow (3D effect), and pulsing blue glow.
- **Completed Lesson:** Deep Navy surface with a Success Green checkmark icon.
- **Locked Lesson:** Flat grey, 50% opacity, with a padlock icon.

### Feedback & Gamification
- **XP Chips:** Small pill-shaped tags with Accent Orange (#FF6B00) backgrounds and white text.
- **Progress Trackers:** Thick, horizontal bars. The "fill" should be a gradient from Primary Blue to Success Green to show growth.
- **Modals:** Used for "Level Up" or "Challenge Complete" screens. These should use a semi-transparent Backdrop Blur and large, centered "Headline-LG" typography.

### Math Display
- Formulas should be presented on a "Slate" component—a slightly darker or lighter version of the background with a 1px soft border to separate logic from instructional text.