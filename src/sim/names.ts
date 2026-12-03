import type { Rng } from './rng';

const FIRST = [
  'Ava', 'Kai', 'Mira', 'Leo', 'Noor', 'Theo', 'Lina', 'Omar', 'Sofia', 'Ravi', 'Yuki', 'Ezra', 'Ines', 'Malik',
  'Zara', 'Jonah', 'Priya', 'Felix', 'Amara', 'Hugo', 'Mei', 'Arjun', 'Elena', 'Tariq', 'Nadia', 'Soren', 'Isla',
  'Diego', 'Hana', 'Rafael', 'Leila', 'Kofi', 'Clara', 'Ben', 'Aiko', 'Mateo', 'Freya', 'Idris', 'Lucia', 'Wen',
  'Asha', 'Niko', 'Rosa', 'Jae', 'Talia', 'Emeka', 'Vera', 'Sami', 'Iris', 'Dev', 'Maya', 'Luca', 'Anya', 'Bao',
];
const LAST = [
  'Okafor', 'Tanaka', 'Silva', 'Novak', 'Haddad', 'Chen', 'Moreau', 'Kowalski', 'Mensah', 'Ivanova', 'Patel',
  'Lindqvist', 'Reyes', 'Nakamura', 'Osei', 'Fischer', 'Duarte', 'Kim', 'Rossi', 'Abara', 'Larsen', 'Wong',
  'Castillo', 'Sato', 'Bauer', 'Nguyen', 'Adeyemi', 'Petrov', 'Costa', 'Hughes', 'Rahman', 'Varga', 'Ortiz',
  'Lee', 'Murphy', 'Singh', 'Holm', 'Mbeki', 'Park', 'Santos',
];

export const randomName = (rng: Rng) => `${rng.pick(FIRST)} ${rng.pick(LAST)}`;
export const randomSurname = (rng: Rng) => rng.pick(LAST);
