// Every animal the pet can be. One painted picture per mood and age; the moods with open eyes also have
// a closed-eyes version for blinking. Adding an animal: its pictures in assets/pet/ (same names as Charlie's,
// with its own prefix) and an entry here. `fit` moves the accessories (drawn for Charlie's head, see
// Accessories.js) onto this animal's head, per age, as an SVG transform in the 480×480 picture space.
import { t } from '../i18n';

export const SPECIES = {
  // Charlie: cut out of the original illustration, bottom faded out. The younger pictures are the adult
  // ones made younger (bigger head and eyes, shorter muzzle), so every mood and blink matches.
  dog: {
    get name() { return t('Куче'); },
    faces: {
      kitten: {
        happy: require('../../assets/pet/charlie-happy-kitten.webp'),
        ecstatic: require('../../assets/pet/charlie-ecstatic-kitten.webp'),
        worried: require('../../assets/pet/charlie-worried-kitten.webp'),
        sad: require('../../assets/pet/charlie-sad-kitten.webp'),
        crying: require('../../assets/pet/charlie-crying-kitten.webp'),
        hungry: require('../../assets/pet/charlie-hungry-kitten.webp'),
        sleeping: require('../../assets/pet/charlie-sleeping-kitten.webp'),
      },
      young: {
        happy: require('../../assets/pet/charlie-happy-young.webp'),
        ecstatic: require('../../assets/pet/charlie-ecstatic-young.webp'),
        worried: require('../../assets/pet/charlie-worried-young.webp'),
        sad: require('../../assets/pet/charlie-sad-young.webp'),
        crying: require('../../assets/pet/charlie-crying-young.webp'),
        hungry: require('../../assets/pet/charlie-hungry-young.webp'),
        sleeping: require('../../assets/pet/charlie-sleeping-young.webp'),
      },
      adult: {
        happy: require('../../assets/pet/charlie-happy.webp'),
        ecstatic: require('../../assets/pet/charlie-ecstatic.webp'),
        worried: require('../../assets/pet/charlie-worried.webp'),
        sad: require('../../assets/pet/charlie-sad.webp'),
        crying: require('../../assets/pet/charlie-crying.webp'),
        hungry: require('../../assets/pet/charlie-hungry.webp'),
        sleeping: require('../../assets/pet/charlie-sleeping.webp'),
      },
    },
    blinks: {
      kitten: {
        happy: require('../../assets/pet/charlie-happy-blink-kitten.webp'),
        worried: require('../../assets/pet/charlie-worried-blink-kitten.webp'),
        sad: require('../../assets/pet/charlie-sad-blink-kitten.webp'),
        hungry: require('../../assets/pet/charlie-hungry-blink-kitten.webp'),
      },
      young: {
        happy: require('../../assets/pet/charlie-happy-blink-young.webp'),
        worried: require('../../assets/pet/charlie-worried-blink-young.webp'),
        sad: require('../../assets/pet/charlie-sad-blink-young.webp'),
        hungry: require('../../assets/pet/charlie-hungry-blink-young.webp'),
      },
      adult: {
        happy: require('../../assets/pet/charlie-happy-blink.webp'),
        worried: require('../../assets/pet/charlie-worried-blink.webp'),
        sad: require('../../assets/pet/charlie-sad-blink.webp'),
        hungry: require('../../assets/pet/charlie-hungry-blink.webp'),
      },
    },
    // The younger pictures enlarge the head around (255, 190)
    fit: {
      kitten: 'translate(255 190) scale(1.2) translate(-255 -190)',
      young: 'translate(255 190) scale(1.1) translate(-255 -190)',
      adult: '',
    },
  },
};

// Saves from before there was a choice are dogs
export const speciesOf = (pet) => (SPECIES[pet?.species] ? pet.species : 'dog');
