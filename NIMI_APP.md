# Odd Bureau User Guide

Welcome to Odd Bureau! Turn everyday tabletop objects into lively, opinionated characters—wire your mug, clock, and hardcover book into a musical contraption, negotiate a tabletop strike into a three-act story show, or investigate an absurd photo mystery.

---

## Three Core Game Modes

### 1. Odd Machine (Sound Contraption)
- **Start with a tabletop photo**—use the built-in AI-created sample scene ("After breakfast") or upload your own JPG, PNG, or WebP photo (up to 32 MB, ideally with at least 3 clearly separated objects).
- Vision localization finds real objects in the photo, and AI assigns each object a fixed acoustic rule for the round (`Source`, `Echo`, `Reverse`, `Raise`, `Slow`, or `Store`).
- Click or drag objects to wire a sound circuit (for example: Clock → Book → Fruit → Cup) within the wire budget to match the target melody, then store notes inside containers and pour them out to listen.

### 2. Strike Negotiation & Three-Act Story Show
- The objects on your table have gone on strike and laid out their demands. You have **1 leave slot** and **1 credit slot**, plus three roles to fill: **Write the story**, **Read aloud**, and **Set the stage**.
- Select each object to inspect its terms—or type a natural-language proposal for the table steward to organize and preview. Review impacts carefully: once confirmed, promises lock in and constrain every remaining choice.
- Once all terms are satisfied, the cast performs an original three-act fairy tale that strictly honors every promise you made.

### 3. Photo Mystery

To start a case, select a text model that supports structured output in capability settings. A regular text model can question witnesses in a saved case.
- Select **Photo mystery** from the top-right header and choose a case style (**Odd theft**, **Collective strike**, or **Secret party**).
- Click detected hotspots in the photo to question objects, record key testimonies into your Clue notebook, ask free-form follow-up questions, and name your suspect once you have collected at least 2 testimonies.

---

## Language Switching

Odd Bureau automatically follows your system or browser language at launch:
- **Chinese locale**: Launches as **奇物局** with Simplified Chinese UI, rules, and character dialogue.
- **Other locales**: Launches as **Odd Bureau** with English UI, narration, and character dialogue.
- After changing your system or browser language, restart the app (or reload the page) for the switch to take effect.
- Existing saves are scoped to their creation language and are not auto-translated; as long as you do not overwrite a mode's save in another language, switching back restores your prior round.
- Starting and saving a new round replaces the previous save in that slot (**Odd machine** and **Strike negotiation** share one playground save; **Photo mystery** keeps its own case save).

---

## Getting Started & AI Capabilities

Install and launch Odd Bureau from Nimi Home on desktop, or play the hosted Web edition via the [Odd Bureau App Page](https://nimi.ai/apps/odd-bureau) or [odd-bureau.nimi.xyz](https://odd-bureau.nimi.xyz/). Open **AI settings** in the top-right corner to choose capabilities for Odd Bureau (model installation and cloud provider connections are managed centrally in Nimi Home):
1. **See objects** *(Required)*: Detects real object boundaries in your photo; detected objects determine the cast.
2. **Create activities** *(Required)*: Generates character rules, strike conditions, mystery testimonies, interrogation replies, and three-act stories.
3. **Let objects speak** *(Optional)*: Reads witness lines and story acts aloud; requires a speech model supporting the active language.

---

## Data, Connections & Limitations

- **Host PC Storage**: Saved photos, mystery cases, conversations, sound circuits, and story shows are stored in Nimi App managed storage on your host PC. Reconnecting to the same account and storage restores saved rounds; unsaved edits and in-flight generations do not auto-resume. Non-sensitive UI preferences stored in the managed desktop container's browser storage may remain after uninstall.
- **Desktop & Web Connections**: Desktop runs inside Nimi's shared managed desktop carrier and follows your local Nimi Home session. The hosted Web edition signs in through the official Nimi login page with no separate Odd Bureau account; your primary PC's Nimi Home and Runtime must remain running with remote access enabled, and first-time Web access requires source confirmation in PC Home. During a brief disconnection, keep drafting your question or negotiation offer on the page. Reconnect before submitting. Use the connection button in the header to check the connection, reconnect or sign out. Signing out closes the workspace. Sign in with the same account to reopen saved progress. Unsent text lasts until you leave the page.
- **On-Demand AI & Rule Honesty**: Running new object detection, text generation, or speech synthesis requires the selected Local or Cloud model to be ready. Cloud routes send only the photo and text needed for that request, and the app never accesses third-party API keys. If fewer than 3 distinct objects are located or a model fails to return valid output, the app reports the failure instead of fabricating detections or faking success. All character stories, testimonies, and tales are AI-generated fiction.
- **Support & Feedback**: Report bugs or share feedback at [Odd Bureau Issues](https://github.com/nimiplatform/nimiapp-odd-bureau/issues).
