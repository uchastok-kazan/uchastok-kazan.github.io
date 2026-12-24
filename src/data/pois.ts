export type PoiKind = 'shop' | 'edu' | 'mosque' | 'med' | 'bus';

export interface InfraPoi {
  id: string;
  label: string;
  kind: PoiKind;
  /** [longitude, latitude] */
  coords: [number, number];
}

export const INFRASTRUCTURE_POIS: InfraPoi[] = [
  // Борисоглебское (ул. Торфяная)
  { id: 'bor-school', label: 'Школа № 47', kind: 'edu', coords: [49.1462, 55.8825] },
  { id: 'bor-clinic', label: 'Поликлиника', kind: 'med', coords: [49.1468, 55.8781] },
  { id: 'bor-bus42', label: 'Конечная авт. 42', kind: 'bus', coords: [49.148216, 55.879588] },
  { id: 'bor-5ka', label: 'Пятёрочка', kind: 'shop', coords: [49.127336, 55.876723] },

  // д. Обухово и с. Сокуры (только ближайшие объекты)
  { id: 'obu-5ka-1', label: 'Пятёрочка (Обухово)', kind: 'shop', coords: [49.434506, 55.614105] },
  { id: 'obu-pharm', label: 'Аптека «Апрель»', kind: 'med', coords: [49.434214, 55.614271] },
  { id: 'obu-school', label: 'Лицей им. Державина', kind: 'edu', coords: [49.393224, 55.620064] },
  { id: 'obu-kinder', label: 'Детский сад (Сокуры)', kind: 'edu', coords: [49.389408, 55.620887] },

  // КП «Лесное Озеро» (Большие Ключи / Кургузи)
  { id: 'les-school-bk', label: 'Школа (Б. Ключи)', kind: 'edu', coords: [48.80694, 55.98169] },
  { id: 'les-kinder', label: 'Детский сад «Рябинка»', kind: 'edu', coords: [48.806218, 55.980211] },
  { id: 'les-school-kurg', label: 'Кургузинская школа', kind: 'edu', coords: [48.840687, 56.01433] },
  { id: 'les-pharm', label: 'Аптека и амбулатория', kind: 'med', coords: [48.814406, 55.980771] },
  { id: 'les-bus-bk', label: 'Ост. Большие Ключи', kind: 'bus', coords: [48.808831, 55.980546] },
  { id: 'les-5ka', label: 'Пятёрочка (Б. Ключи)', kind: 'shop', coords: [48.804564, 55.980988] },

  // д. Берновые Ковали (рядом Шигали)
  { id: 'ber-school', label: 'Школа и детсад', kind: 'edu', coords: [49.038429, 55.942291] },
  { id: 'ber-bus', label: 'Остановка (Шигали)', kind: 'bus', coords: [49.0369, 55.9701] },
  { id: 'ber-magnit', label: 'Магнит (Шигали)', kind: 'shop', coords: [49.036709, 55.970483] },

  // с. Высокая Гора (ближайшие школы, детсад, магазин)
  { id: 'vg-school3', label: 'Школа № 3', kind: 'edu', coords: [49.319279, 55.916686] },
  { id: 'vg-school5', label: 'Школа № 5', kind: 'edu', coords: [49.328292, 55.894311] },
  { id: 'vg-school4', label: 'Школа № 4', kind: 'edu', coords: [49.326641, 55.90545] },
  { id: 'vg-kinder', label: 'Детский сад «Сандугач»', kind: 'edu', coords: [49.327606, 55.906594] },
  { id: 'vg-5ka', label: 'Пятёрочка (В. Гора)', kind: 'shop', coords: [49.319963, 55.906064] },
];
