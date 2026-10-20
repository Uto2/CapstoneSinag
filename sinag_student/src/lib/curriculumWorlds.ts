import curriculum from './mathCurriculum.json';

// Display titles summarize the supplied week groups; they are not lesson content.
const titles: Record<number, string[][]> = {
  7: [
    ['Drawing polygons', 'Angle pairs & polygon types', 'Polygon angles', 'Percentages & money', 'Financial planning', 'Rates', 'Representing rational numbers', 'Rational number operations', '', 'Roots & irrational numbers'],
    ['Converting measurements', '', 'Cylinder volume', 'Pyramid volume', 'Sets & Venn diagrams', 'Real numbers & data collection', 'Organizing & interpreting data', '', 'Introducing integers', 'Comparing integers'],
    ['Adding & subtracting integers', 'Integer operations & GEMDAS', 'Absolute value & unknowns', 'Evaluating expressions', 'Expressions & equality', 'Equations & formulas', 'Solving for unknowns', 'Experiments & outcomes', 'Outcomes & scientific notation', 'Scientific notation operations'],
  ],
  8: [
    ['Measures of central tendency', 'Interpreting averages', 'Polynomials & factoring', '', '', 'Rational algebraic expressions', '', '', 'Sequences & coordinates', 'Distance & midpoint'],
    ['Pyramid volume', 'Cones & spheres', 'Triangle relationships', 'Financial problem solving', 'Linear equations', 'Linear inequalities', 'Inequalities & ordered pairs', 'Slope & equations of lines', '', 'Graphing lines'],
    ['Introducing linear systems', 'Solving linear systems', '', '', 'Inequalities in two variables', 'Variability & data', 'Graphs & probability', 'Sample spaces & counting', 'Single-event probability', 'Combined events'],
  ],
  9: [
    ['Geometric foundations', 'Lines & angle pairs', 'Relations & functions', '', 'Graphing linear functions', 'Functions & line relationships', 'Quadrilaterals & parallelograms', '', 'Parallelogram problems', 'Parallelogram proofs'],
    ['Trapezoids, kites & reasoning', '', 'Postulates & triangle congruence', 'Triangle theorems', 'Constructions & proofs', 'Quadratic relationships', 'Parabolas & transformations', 'Graphing quadratics', 'Zeros & quadratic equations', 'Quadratic problems'],
    ['Statistical claims & events', 'Probability & interest', '', 'Calculating compound interest', 'Interest & depreciation formulas', 'Financial applications', 'Circle angles & relationships', '', 'Circle lengths & areas', 'Sectors & shaded areas'],
  ],
  10: [
    ['Law of sines', 'Law of cosines', 'Coordinate transformations', 'Triangles & bearings', 'Quadratic inequalities', '', 'Regions & absolute value', 'Measures of position', 'Box plots & outliers', 'Percentile ranks'],
    ['Exponents & radicals', 'Radical operations', 'Quadratic roots & equations', '', 'Quadratic applications', 'Radical equations & circles', 'Graphing circles', '', 'Circle equations & coordinate geometry', ''],
    ['Statistical claims & events', 'Probability & interest', '', 'Calculating compound interest', 'Interest & depreciation formulas', 'Financial applications', 'Circle angles & relationships', '', 'Circle lengths & areas', 'Sectors & shaded areas'],
  ],
};

export type WorldTopic = {
  id: string; grade: number; term: number; week: string; domain: string; title: string; level: number;
  objectives: { id: string; text: string }[];
};
export type CurriculumWorld = { stage: number; title: string; topics: WorldTopic[] };

export function curriculumWorlds(grade: number, term: number | null = null): CurriculumWorld[] {
  if (!titles[grade]) return [];
  return ['First Term', 'Second Term', 'Third Term'].map((title, stage) => {
    const topics = new Map<string, WorldTopic>();
    curriculum.forEach((item, index) => {
      const week = Number(item.week.match(/\d+/)?.[0]);
      if (item.grade !== grade || item.term !== stage + 1) return;
      const id = `${grade}:${item.term}:${item.week}:${item.domain}`;
      const topic = topics.get(id) ?? { id, grade, term: item.term, week: item.week, domain: item.domain,
        title: titles[grade][stage][week - 1] || item.domain, level: topics.size + 1, objectives: [] };
      topic.objectives.push({ id: `${grade}:${item.term}:${index}`, text: item.objective });
      topics.set(id, topic);
    });
    return { stage, title, topics: term === null || term === stage + 1 ? [...topics.values()] : [] };
  });
}

const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').replace(/[.!]+$/, '').toLocaleLowerCase();
export type CurriculumModule = { term_number?: number; skill_name: string };

// Match only an exact competency, never infer coverage from keywords or order.
export function modulesForTopic<T extends CurriculumModule>(topic: WorldTopic, modules: T[]): T[] {
  return modules.filter(module => module.term_number === topic.term &&
    topic.objectives.some(objective => normalize(objective.text) === normalize(module.skill_name)));
}
