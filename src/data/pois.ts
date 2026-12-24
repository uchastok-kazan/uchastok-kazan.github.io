export type PoiKind = 'shop' | 'edu' | 'mosque' | 'med' | 'bus';

export interface InfraPoi {
  id: string;
  label: string;
  kind: PoiKind;
  /** [longitude, latitude] */
  coords: [number, number];
}

// All coordinates verified via official edu.tatar.ru / 2GIS addresses + Nominatim zoom-18 reverse check
export const INFRASTRUCTURE_POIS: InfraPoi[] = [
  // Авиастроительный р-н / Кадышево / Сухая Река / Борисоглебское
  { id: 'avia-sch147', label: 'Школа № 147', kind: 'edu', coords: [49.135692, 55.897911] },
  { id: 'avia-sch60', label: 'Школа № 60', kind: 'edu', coords: [49.083061, 55.877465] },
  { id: 'avia-sch62', label: 'Школа № 62', kind: 'edu', coords: [49.094304, 55.864101] },
  { id: 'avia-gym33', label: 'Гимназия № 33', kind: 'edu', coords: [49.084803, 55.865375] },
  { id: 'avia-lic145', label: 'Лицей № 145', kind: 'edu', coords: [49.101934, 55.857625] },
  { id: 'avia-ds22', label: 'Детсад № 22', kind: 'edu', coords: [49.136114, 55.899198] },
  { id: 'avia-ds20', label: 'Детсад № 20', kind: 'edu', coords: [49.096492, 55.863466] },
  { id: 'avia-ds141', label: 'Детсад № 141', kind: 'edu', coords: [49.095041, 55.859757] },
  { id: 'avia-ds123', label: 'Детсад № 123', kind: 'edu', coords: [49.079192, 55.85008] },
  { id: 'bor-amb3', label: 'Амбулатория № 3', kind: 'med', coords: [49.13302, 55.900017] },
  { id: 'bor-dgkb7', label: 'Детская поликлиника № 2', kind: 'med', coords: [49.09155, 55.868013] },
  { id: 'bor-bus42', label: 'Конечная авт. 42', kind: 'bus', coords: [49.148216, 55.879588] },
  { id: 'bor-5ka', label: 'Пятёрочка', kind: 'shop', coords: [49.127336, 55.876723] },

  // д. Берновые Ковали / Шигали / п. Озёрный / с. Бишня
  { id: 'ber-sch-ozer', label: 'Школа (п. Озёрный)', kind: 'edu', coords: [49.038429, 55.942291] },
  { id: 'ber-sch-bishnya', label: 'Школа и детсад (Бишня)', kind: 'edu', coords: [48.932602, 55.998013] },
  { id: 'ber-ds-aygul', label: 'Детсад «Айгуль»', kind: 'edu', coords: [49.039407, 55.968404] },
  { id: 'ber-ds-balachak', label: 'Детсад «Балачак»', kind: 'edu', coords: [49.012335, 55.971174] },
  { id: 'ber-bus', label: 'Ост. Берновые Ковали (93)', kind: 'bus', coords: [49.041767, 55.986998] },
  { id: 'ber-magnit', label: 'Магнит (Шигали)', kind: 'shop', coords: [49.036709, 55.970483] },

  // д. Обухово / с. Сокуры / с. Кирби / д. Каипы / с. Большие Кабаны
  { id: 'obu-school', label: 'Лицей им. Державина', kind: 'edu', coords: [49.393224, 55.620064] },
  { id: 'obu-sch-kirbi', label: 'Кирбинская школа', kind: 'edu', coords: [49.31702, 55.561254] },
  { id: 'obu-sch-bkaban', label: 'Большекабанская школа', kind: 'edu', coords: [49.308449, 55.650236] },
  { id: 'obu-kinder', label: 'Детсад «Ромашка»', kind: 'edu', coords: [49.389408, 55.620887] },
  { id: 'obu-ds-kaipy', label: 'Детсад «Теремок» (Каипы)', kind: 'edu', coords: [49.478628, 55.57698] },
  { id: 'obu-ds-bkaban', label: 'Детсад «Ладушки»', kind: 'edu', coords: [49.3001, 55.651998] },
  { id: 'obu-pharm', label: 'Аптека «Апрель»', kind: 'med', coords: [49.434214, 55.614271] },
  { id: 'obu-bus', label: 'Ост. Обухово', kind: 'bus', coords: [49.418636, 55.609421] },
  { id: 'obu-5ka-1', label: 'Пятёрочка (Обухово)', kind: 'shop', coords: [49.434506, 55.614105] },

  // с. Высокая Гора / ст. Высокая Гора / д. Эстачи
  { id: 'vg-school3', label: 'Школа № 3', kind: 'edu', coords: [49.319279, 55.916686] },
  { id: 'vg-school5', label: 'Школа № 5', kind: 'edu', coords: [49.328292, 55.894311] },
  { id: 'vg-school4', label: 'Школа № 4', kind: 'edu', coords: [49.326641, 55.90545] },
  { id: 'vg-school6', label: 'Школа № 6', kind: 'edu', coords: [49.313788, 55.890281] },
  { id: 'vg-sch1', label: 'Школа № 1', kind: 'edu', coords: [49.306393, 55.93286] },
  { id: 'vg-ds-belekech', label: 'Детсад «Бэлэкэч»', kind: 'edu', coords: [49.320064, 55.915905] },
  { id: 'vg-kinder', label: 'Детсад «Сандугач»', kind: 'edu', coords: [49.327606, 55.906594] },
  { id: 'vg-ds-turgay', label: 'Детсад «Тургай»', kind: 'edu', coords: [49.293885, 55.929899] },
  { id: 'est-kinder', label: 'Детсад «Шаян»', kind: 'edu', coords: [49.352792, 55.871214] },
  { id: 'vg-5ka', label: 'Пятёрочка (В. Гора)', kind: 'shop', coords: [49.319963, 55.906064] },

  // КП «Лесное Озеро» (Б. Ключи / Б. Кургузи / Б. Яки / Бело-Безводное)
  { id: 'les-school-bk', label: 'Школа (Б. Ключи)', kind: 'edu', coords: [48.80694, 55.98169] },
  { id: 'les-school-kurg', label: 'Кургузинская школа', kind: 'edu', coords: [48.840687, 56.01433] },
  { id: 'les-school-yaki', label: 'Большеякинская школа', kind: 'edu', coords: [48.79694, 56.0205] },
  { id: 'les-sch-raifa', label: 'Раифская СОШ', kind: 'edu', coords: [48.762548, 55.921981] },
  { id: 'les-kinder', label: 'Детсад «Рябинка»', kind: 'edu', coords: [48.806218, 55.980211] },
  { id: 'les-ds-altynchech', label: 'Детсад «Алтынчеч»', kind: 'edu', coords: [48.840687, 56.01433] },
  { id: 'les-ds-chulpan', label: 'Детсад «Чулпан»', kind: 'edu', coords: [48.79694, 56.0205] },
  { id: 'les-ds-elochka', label: 'Детсад «Ёлочка»', kind: 'edu', coords: [48.765568, 55.919725] },
  { id: 'les-pharm', label: 'Аптека и амбулатория', kind: 'med', coords: [48.814406, 55.980771] },
  { id: 'les-bus-bk', label: 'Ост. Большие Ключи', kind: 'bus', coords: [48.808831, 55.980546] },
  { id: 'les-5ka', label: 'Пятёрочка (Б. Ключи)', kind: 'shop', coords: [48.804564, 55.980988] },
];
