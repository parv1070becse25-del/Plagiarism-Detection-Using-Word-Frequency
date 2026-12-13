/**
 * Original demo texts written for this project: a source, a close rewrite that reuses
 * long phrases, and an unrelated text. Together they show high, moderate and low overlap.
 */
export const SAMPLE_DOCUMENTS = [
  {
    name: 'Heat islands, source',
    content: 'Cities are often several degrees warmer than the countryside around them, an effect known as the urban heat island. Dark roofs, asphalt roads and concrete walls absorb sunlight during the day and release it slowly after sunset, so city nights stay warm long after the fields have cooled. Tall buildings trap that heat and block the breeze, while air conditioners and traffic add waste heat of their own.\n\nThe result is more than discomfort: heat islands raise electricity demand, worsen air quality and increase the risk of heat stroke for older residents. Planting street trees, painting roofs white and building parks along rivers are some of the cheapest ways to bring urban temperatures back down.',
  },
  {
    name: 'Heat islands, rewrite',
    content: 'An urban heat island is what happens when a city becomes several degrees warmer than the countryside around it. During the day, dark roofs, asphalt roads and concrete walls absorb sunlight and release it slowly after sunset, which is why city nights stay warm long after the fields have cooled. Tall buildings also trap that heat and block the breeze.\n\nHeat islands are not only uncomfortable. They raise electricity demand, worsen air quality and increase the risk of heat stroke for older residents. Some of the cheapest ways to bring urban temperatures back down are planting street trees and painting roofs white.',
  },
  {
    name: 'Honeybee navigation',
    content: 'Honeybees find their way home using the position of the sun, even on cloudy days, because their eyes can detect patterns of polarised light in the sky. When a forager discovers a rich patch of flowers, she returns to the hive and performs a waggle dance on the vertical comb.\n\nThe angle of the dance tells her sisters which direction to fly relative to the sun, and the length of each waggle run encodes the distance. Younger bees follow the dancer closely, memorise the message and set off to collect nectar. Researchers have decoded thousands of these dances to map where colonies feed across a season.',
  },
];
