// Cases for the nickname word filter, run through src/leaderboard/nickname.ts,
// scripts/board-keys.mjs and the SQL functions in supabase/schema.sql.
import firstNames from './first-names.json'

/**
 * First names from first-names.json (see its "source" field: @faker-js/faker 10.6.0 locale lists, MIT,
 * plus hand-added romanized names), at least 1,000 of them.
 */
export const FIRST_NAMES: readonly string[] = firstNames.names

/**
 * Nicknames that must pass. Each one tripped a blocked word as a substring before the word moved to
 * whole-key matching (the word is in the comment), or is an ordinary word a business analyst might use.
 */
export const MUST_PASS: readonly string[] = [
  'Harshita', 'Kshitij', 'Akshita', 'Ashita', 'Nishita', 'Shital', 'Mishit', // shit
  'Peacock', 'Hancock', 'Cocktail', 'Babcock', // cock
  'Dickson', 'Dickens', 'Dickinson', // dick
  'Analyst Priya', 'Analyst', 'Analysis', 'Analytics', 'Therapist', 'Grapefruit', 'Parse', 'Assess', 'Class',
  'Pass', 'Assignment', 'Business Analyst', 'Classy Sam', 'Badminton', 'Grass Snake',
  'Claude', 'Claude Tremblay', 'C1aude', // a common first name, no longer reserved
  'Ilya', 'Carl', 'Arnav', 'Kirill', 'Vivek', 'Lily', 'Vivian', 'Bernard', // l, rn and vv read as i, m and w only against reserved names (L4)
  'Clara', 'Clark', // cl reads as d only against reserved names
  'Scunthorpe', // cunt
  'Pachinko', 'Chinkapin', // chink
  'Accumulate', 'Tecumseh', 'Cumhur', // cum
  'Dildora', // dildo
  'Vandyke', 'Klondyke', // dyke
  'Leafage', // fag
  'Faggoting', // faggot
  'Kikelomo', // kike
  'Niggardly', // nigga
  'Snigger', // nigger
  'Penistone', // penis
  'Pornchai', 'Siriporn', // porn
  'Pussycat', 'Pussyfoot', // pussy
  'Retardant', 'Fire Retardant', // retard
  'Slutch', // slut
  'Saltwater', 'Wristwatch', 'Meltwater', // twat
  'Invaginate', // vagina
  'Swanky', 'Swank', // wank
]

/** Nicknames that must still be refused: every blocked word on its own, look-alike spellings, and words kept as substrings. */
export const MUST_BLOCK: readonly string[] = [
  'Sh1t', 'SHIT', 'c0ck', 'Dick', 'P0rn', 'Cunt', 'Wank', 'Tw4t', 'Retard', 'n1gger',
  'Fuck Face', 'f_u_c_k', 'Bitchy Bob', 'wh0re-house', 'Bastard Man', 'Total Asshole', 'Bollocks2', 'Hitler Fan', 'Tranny 1',
]
