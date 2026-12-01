import { createProject } from '@/modules/city/createProject';
import { generateSyntheticCity } from '@/modules/city/synthetic';
import { ratingMeta } from '@/modules/rating/meta';
import { projectRepository } from '@/modules/save/projectRepository';

/** Создаёт обычный проект с синтетическим городом (для проверки производительности на своём устройстве). */
export async function createSyntheticProject(buildings: number): Promise<string> {
  const title = `Тестовый город: ${buildings.toLocaleString('ru-RU')} зданий`;
  const project = createProject({ name: title, region: '', country: '', foundedYear: 1950, kind: 'city', history: 'Синтетический город для проверки производительности. Можно удалить.', initialPopulation: null, description: '' });
  const { objects } = generateSyntheticCity(project.id, buildings);
  await projectRepository.commit(project, objects);
  // тестовый город не участвует в общем рейтинге
  await ratingMeta.markSynthetic(project.id);
  return project.id;
}
