# Plan: from comparing products to tracking what we eat

## Goal
Answer four questions: what did we buy, is it good for *me*, how much do we eat, and what should we buy next time.

## Principles
- Adding something must take under 10 seconds, or nobody keeps doing it.
- Estimates are labelled as estimates. No medical advice.
- Each phase is useful on its own. Start the next one only if the previous one is really used.

## Phases

### 0. Compare (built)
Scan or type 2-3 products, see which suits a goal. Saved products, warning seals, optional label photo.
**Move on when:** used on 3 real shopping trips.

### 1. My pantry and purchases (built)
- Account per person, a shared household.
- "I bought this": product, quantity, price (optional), date.
- History by week; spending and seals per week.
- Needs: Postgres, FastAPI, login. Saved products move from the phone to the server.
**Move on when:** 3 weeks of purchases are recorded without giving up.

### 2. What is good for me (built)
- Profile: goal, allergies; optionally weight, height, age and activity for daily targets.
- Each product is marked fine / in moderation / avoid, with the reason.
- "Better alternative" among products we already know.

### 3. How much we consume (built)
- "Ate it" / "half" / "finished" on pantry items, per person. No weighing required.
- Weekly view: calories, protein, sugar, sodium against targets; waste (thrown away).

### 4. Less typing
- Photo of the supermarket receipt fills the purchase list (AI).
- Shopping list suggested from habits and what is running out.

## Architecture
- Modular monolith: React PWA + FastAPI + Postgres, one compose file, isolated to this app.
- Backend modules: `accounts`, `catalog`, `purchases`, `consumption`, `insights`, `vision` (AI).
- API under `/api/v1`, OpenAPI from FastAPI; database migrations with Alembic.

## Data model (sketch)
| Entity | Main fields |
|---|---|
| Household | name |
| User | household, username, password, private profile (goal, allergies, measures) |
| Product | barcode, name, type, grams per package, allergens, nutrients per 100 g, grams per package, source (OFF / manual / AI) |
| Purchase | household, buyer, product, packages, total price, date (no store yet) |
| Consumption | user, purchase, packages eaten or thrown away, date |

## Before phase 1
- **Hosting with a database.** Free tiers pause or expire and change often: compare them when we get there.
- **Personal data.** Accounts, weight and allergies are sensitive. Colombia's Ley 1581 de 2012 requires consent and a way to delete data.
- **Backups**, as soon as there is data you would miss.
- **Scoring.** Have a nutritionist look at the weights before others rely on them.

## Open questions
1. Is this for you alone, your household, or the people you share the house with?
2. Do you want to track prices and spending?
3. Should others outside the house ever use it?
