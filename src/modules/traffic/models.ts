/** Пустой цвет — родная окраска модели. Машины потока. Новая модель добавляется одной строкой: тип и вариант объекта каталога (или файл модели). */
export interface CarModel {
  id: string; type: 'car' | 'modelCar' | 'dumpTruck'; variant: string;
  length: number; width: number; height: number;
  /** Как часто встречается. */
  weight: number; colors: string[]; bus?: boolean;
}

const PAINT = ['#b23a3a', '#2f5f9e', '#e8e4da', '#5a5f66'];

export const CAR_MODELS: CarModel[] = [
  { id: 'vaz2101', type: 'car', variant: 'sedan', length: 4.07, width: 1.61, height: 1.44, weight: 3, colors: PAINT },
  { id: 'vaz2103', type: 'modelCar', variant: 'vaz2103', length: 4.12, width: 1.62, height: 1.44, weight: 3, colors: ['#b23a3a', '#e8e4da'] },
  { id: 'vaz2109', type: 'car', variant: 'hatch', length: 4, width: 1.65, height: 1.4, weight: 3, colors: PAINT },
  { id: 'uaz', type: 'car', variant: 'van', length: 4.4, width: 1.95, height: 2.1, weight: 0.35, colors: [''] },
  { id: 'marshrutka', type: 'car', variant: 'van', length: 4.4, width: 1.95, height: 2.1, weight: 0.15, colors: [''] },
  { id: 'paz', type: 'car', variant: 'bus', length: 7, width: 2.5, height: 2.95, weight: 0.1, colors: [''], bus: true },
  { id: 'truck', type: 'car', variant: 'truck', length: 7, width: 2.4, height: 3, weight: 1, colors: ['#2f5f9e', '#3f6b4c', '#b23a3a'] },
  { id: 'dump', type: 'dumpTruck', variant: '', length: 8, width: 2.8, height: 3.2, weight: 0.4, colors: ['#d9772f', '#4f6b8a'] },
];
