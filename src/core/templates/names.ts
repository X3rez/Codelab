import type { ProjectMode } from '../toolchain/types';

export interface Template {
  /** Folder name inside `/templates`. */
  id: string;
  mode: ProjectMode;
  name: string;
  description: string;
}

export const TEMPLATES: readonly Template[] = [
  { id: 'js-hello-world', mode: 'javascript', name: 'Hello World', description: 'The smallest program, and how to run it.' },
  { id: 'js-string-methods', mode: 'javascript', name: 'String Methods', description: 'Search, slice, replace and split text.' },
  { id: 'js-array-methods', mode: 'javascript', name: 'Array Methods', description: 'map, filter, reduce, sorting and grouping.' },
  { id: 'js-object-methods', mode: 'javascript', name: 'Object Methods', description: 'Read, copy, transform and freeze objects.' },
  { id: 'js-functions', mode: 'javascript', name: 'Functions', description: 'Arrows, defaults, closures and composition.' },
  { id: 'js-async-await', mode: 'javascript', name: 'Async/Await', description: 'Wait for results, handle errors, save time.' },
  { id: 'js-promises', mode: 'javascript', name: 'Promises', description: 'Chain and combine all, race, any and allSettled.' },
  { id: 'js-oop', mode: 'javascript', name: 'Object-Oriented Programming', description: 'Classes, inheritance and private fields in modules.' },
  { id: 'js-destructuring', mode: 'javascript', name: 'Destructuring', description: 'Unpack objects, arrays and parameters.' },
  { id: 'js-map-set', mode: 'javascript', name: 'Map and Set', description: 'Count, remove duplicates and compare groups.' },
  { id: 'ts-basic-types', mode: 'typescript', name: 'Basic Types', description: 'Annotations, inference, tuples and unknown.' },
  { id: 'ts-interfaces', mode: 'typescript', name: 'Interfaces', description: 'Describe objects, functions and dictionaries.' },
  { id: 'ts-type-aliases', mode: 'typescript', name: 'Type Aliases', description: 'Name, combine and derive types.' },
  { id: 'ts-generics', mode: 'typescript', name: 'Generics', description: 'Functions and classes that keep exact types.' },
  { id: 'ts-classes', mode: 'typescript', name: 'Classes', description: 'Abstract classes, access and overrides.' },
  { id: 'ts-utility-types', mode: 'typescript', name: 'Utility Types', description: 'Partial, Pick, Record, Awaited and more.' },
  { id: 'ts-union-types', mode: 'typescript', name: 'Union Types', description: 'Model states and check that all are handled.' },
  { id: 'ts-type-narrowing', mode: 'typescript', name: 'Type Narrowing', description: 'typeof, in, type guards and assertions.' },
  { id: 'web-blank', mode: 'web', name: 'Blank Project', description: 'HTML, CSS and JavaScript, nearly empty.' },
  { id: 'web-responsive-layout', mode: 'web', name: 'Responsive Layout', description: 'One to three columns with a collapsing menu.' },
  { id: 'web-css-grid', mode: 'web', name: 'CSS Grid Playground', description: 'Change columns and gaps, see the CSS.' },
  { id: 'web-flexbox', mode: 'web', name: 'Flexbox Playground', description: 'Try every alignment on real boxes.' },
  { id: 'web-css-animations', mode: 'web', name: 'CSS Animations', description: 'Keyframes, delays, transitions and SVG.' },
  { id: 'web-dom-manipulation', mode: 'web', name: 'DOM Manipulation', description: 'A task list with forms and events.' },
  { id: 'web-interactive-components', mode: 'web', name: 'Interactive Components', description: 'Accessible tabs, accordion and dialog.' },
  { id: 'web-canvas', mode: 'web', name: 'Canvas Playground', description: 'An animation that reacts to the pointer.' },
];
