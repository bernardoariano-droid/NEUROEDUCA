/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * NEUROEDUCA - Divisão Político-Administrativa de Angola (Lei n.º 14/24 de 5 de Setembro)
 * 21 Províncias e Municípios Oficiais da República de Angola
 */

export interface AngolaProvinceInfo {
  name: string;
  capital: string;
  municipalities: string[];
}

export const ANGOLA_DIVISAO_ADMINISTRATIVA: AngolaProvinceInfo[] = [
  {
    name: 'Bengo',
    capital: 'Dande',
    municipalities: [
      'Ambriz',
      'Barra do Dande',
      'Bula Atumba',
      'Dande',
      'Muxaluando',
      'Nambuangongo',
      'Pango Aluquém',
      'Panguila',
      'Piri',
      'Quibaxe',
      'Quicunzo',
      'Úcua'
    ]
  },
  {
    name: 'Benguela',
    capital: 'Benguela',
    municipalities: [
      'Babaera',
      'Baía Farta',
      'Balombo',
      'Benguela',
      'Biópio',
      'Bocoio',
      'Bolonguera',
      'Caimbambo',
      'Canhamela',
      'Capupa',
      'Catengue',
      'Catumbela',
      'Chicuma',
      'Chila',
      'Chindumbo',
      'Chongorói',
      'Cubal',
      'Dombe Grande',
      'Egito Praia',
      'Ganda',
      'Iambala',
      'Lobito',
      'Navegantes'
    ]
  },
  {
    name: 'Bié',
    capital: 'Cuito',
    municipalities: [
      'Andulo',
      'Belo Horizonte',
      'Calucinga',
      'Camacupa',
      'Cambândua',
      'Catabola',
      'Chicala',
      'Chinguar',
      'Chipeta',
      'Chitembo',
      'Cuemba',
      'Cuito',
      'Cunhinga',
      'Luando',
      'Lúbia',
      'Mumbué',
      'Nharêa',
      'Ringoma',
      'Umpulo'
    ]
  },
  {
    name: 'Cabinda',
    capital: 'Cabinda',
    municipalities: [
      'Belize',
      'Buco Zau',
      'Cabinda',
      'Cacongo',
      'Liambo',
      'Massabi',
      'Miconje',
      'Necuto',
      'Ngoio',
      'Tando Zinze'
    ]
  },
  {
    name: 'Cuando',
    capital: 'Mavinga',
    municipalities: [
      'Cuito Cuanavale',
      'Dima',
      'Dirico',
      'Luengue',
      'Luiana',
      'Mavinga',
      'Mucusso',
      'Rivungo',
      'Xipundo'
    ]
  },
  {
    name: 'Cuanza Norte',
    capital: 'Cazengo',
    municipalities: [
      'Aldeia Nova',
      'Ambaca',
      'Banga',
      'Bolongongo',
      'Caculo Cabaça',
      'Cambambe',
      'Cazengo',
      'Cêrca',
      'Golungo Alto',
      'Lucala',
      'Luinga',
      'Massangano',
      'Ngonguembo',
      'Quiculungo',
      'Samba Caju',
      'Tango',
      'Terreiro'
    ]
  },
  {
    name: 'Cuanza Sul',
    capital: 'Sumbe',
    municipalities: [
      'Amboiva',
      'Boa Entrada',
      'Calulo',
      'Cassongue',
      'Conda',
      'Condé',
      'Ebo',
      'Gabela',
      'Gangula',
      'Gungo',
      'Lonhe',
      'Munenga',
      'Mussende',
      'Pambangala',
      'Porto Amboím',
      'Quenha',
      'Quibala',
      'Quilenda',
      'Quirimbo',
      'Quissongo',
      'Sanga',
      'Seles',
      'Sumbe',
      'Waku Kungo'
    ]
  },
  {
    name: 'Cubango',
    capital: 'Menongue',
    municipalities: [
      'Caiundo',
      'Calai',
      'Chinguanja',
      'Cuangar',
      'Cuchi',
      'Cutato',
      'Longa',
      'Mavengue',
      'Menongue',
      'Nancova',
      'Savate'
    ]
  },
  {
    name: 'Cunene',
    capital: 'Cuanhama',
    municipalities: [
      'Cafima',
      'Cahama',
      'Chiéde',
      'Chissuata',
      'Chitado',
      'Cuanhama',
      'Curoca',
      'Cuvelai',
      'Humbe',
      'Mupa',
      'Namacunde',
      'Naulila',
      'Nehone',
      'Ombadja'
    ]
  },
  {
    name: 'Huambo',
    capital: 'Huambo',
    municipalities: [
      'Alto Hama',
      'Bailundo',
      'Bimbe',
      'Caála',
      'Cachiungo',
      'Chicala Choloanga',
      'Chilata',
      'Chinjenje',
      'Cuima',
      'Ecunha',
      'Galanga',
      'Huambo',
      'Londuimbali',
      'Longonjo',
      'Mungo',
      'Sambo',
      'Ucuma'
    ]
  },
  {
    name: 'Huíla',
    capital: 'Lubango',
    municipalities: [
      'Caconda',
      'Cacula',
      'Caluquembe',
      'Capelongo',
      'Capunda Cavilongo',
      'Chibia',
      'Chicomba',
      'Chicungo',
      'Chipindo',
      'Chituto',
      'Cuvango',
      'Dongo',
      'Galangue',
      'Gambos',
      'Hoque',
      'Humpata',
      'Jamba Mineira',
      'Lubango',
      'Matala',
      'Palanca',
      'Quilengues',
      'Quipungo',
      'Viti Vivali'
    ]
  },
  {
    name: 'Icolo e Bengo',
    capital: 'Catete',
    municipalities: [
      'Bom Jesus',
      'Cabiri',
      'Cabo Ledo',
      'Calumbo',
      'Catete',
      'Quiçama',
      'Sequele'
    ]
  },
  {
    name: 'Luanda',
    capital: 'Ingombota',
    municipalities: [
      'Belas',
      'Cacuaco',
      'Camama',
      'Cazenga',
      'Hoji ya Henda',
      'Ingombota',
      'Kilamba',
      'Kilamba Kiaxi',
      'Maianga',
      'Mulenvos',
      'Mussulo',
      'Rangel',
      'Samba',
      'Sambizanga',
      'Talatona',
      'Viana'
    ]
  },
  {
    name: 'Lunda Norte',
    capital: 'Dundo',
    municipalities: [
      'Cafunfo',
      'Camaxilo',
      'Cambulo',
      'Canzar',
      'Capenda Camulemba',
      'Cassanje Calucala',
      'Caungula',
      'Chitato',
      'Cuango',
      'Cuilo',
      'Dundo',
      'Lóvua',
      'Luangue',
      'Lubalo',
      'Lucapa',
      'Luremo',
      'Mussungue',
      'Xá Cassau',
      'Xá Muteba'
    ]
  },
  {
    name: 'Lunda Sul',
    capital: 'Saurimo',
    municipalities: [
      'Alto Chicapa',
      'Cacolo',
      'Cassai-Sul',
      'Cassengo',
      'Cazage',
      'Chiluage',
      'Dala',
      'Luma Cassai',
      'Muaconda',
      'Muangueji',
      'Muriege',
      'Saurimo',
      'Sombo',
      'Xassengue'
    ]
  },
  {
    name: 'Malanje',
    capital: 'Malanje',
    municipalities: [
      'Caculama',
      'Cacuso',
      'Cahombo',
      'Calandula',
      'Cambo Suinginge',
      'Cambundi Catembo',
      'Cangandala',
      'Capunda',
      'Cateco Cangola',
      'Cuale',
      'Cunda dya Baze',
      'Kiwaba Nzoji',
      'Luquembo',
      'Malanje',
      'Marimba',
      'Massango',
      'Mbanji ya Ngola',
      'Milando',
      'Muquixe',
      'Ngola Luiji',
      'Pungo a Ndongo',
      'Quela',
      'Quêssua',
      'Quihuhu',
      'Quirima',
      'Quitapa',
      'Xandel'
    ]
  },
  {
    name: 'Moxico',
    capital: 'Luena',
    municipalities: [
      'Alto Cuito',
      'Camanongue',
      'Cangamba',
      'Cangumbe',
      'Chiúme',
      'Léua',
      'Lucusse',
      'Luena',
      'Lumbala Nguimbo',
      'Lutembo',
      'Lutuai',
      'Ninda'
    ]
  },
  {
    name: 'Moxico Leste',
    capital: 'Cazombo',
    municipalities: [
      'Caianda',
      'Cameia',
      'Cazombo',
      'Lago Dilolo',
      'Lóvua do Zambeze',
      'Luacano',
      'Luau',
      'Macondo',
      'Nana Candundo'
    ]
  },
  {
    name: 'Namibe',
    capital: 'Moçâmedes',
    municipalities: [
      'Bibala',
      'Cacimbas',
      'Camucuio',
      'Iona',
      'Lucira',
      'Moçâmedes',
      'Sacomar',
      'Tômbwa',
      'Virei'
    ]
  },
  {
    name: 'Uíge',
    capital: 'Uíge',
    municipalities: [
      'Alto Zaza',
      'Ambuíla',
      'Bembe',
      'Bungo',
      'Cangola',
      'Damba',
      'Dange Quitexe',
      'Lucunga',
      'Maquela do Zombo',
      'Massau',
      'Milunga',
      'Mucaba',
      'Negage',
      'Nova Esperança',
      'Nsosso',
      'Puri',
      'Quimbele',
      'Quipedro',
      'Sacandica',
      'Sanza Pombo',
      'Songo',
      'Uíge',
      'Vista Alegre'
    ]
  },
  {
    name: 'Zaire',
    capital: 'Mbanza Kongo',
    municipalities: [
      'Cuimba',
      'Lufico',
      'Luvo',
      'Mbanza Kongo',
      'Nóqui',
      'Nzeto',
      'Quêlo',
      'Quindeje',
      'Serra de Canda',
      'Soyo',
      'Tomboco'
    ]
  }
];

export const ANGOLA_PROVINCES: string[] = ANGOLA_DIVISAO_ADMINISTRATIVA.map((p) => p.name);

export const ANGOLA_PROVINCES_COUNT = ANGOLA_DIVISAO_ADMINISTRATIVA.length; // 21

export const ANGOLA_MUNICIPALITIES_COUNT = ANGOLA_DIVISAO_ADMINISTRATIVA.reduce(
  (sum, prov) => sum + prov.municipalities.length,
  0
);

export const ANGOLA_MUNICIPALITIES_BY_PROVINCE: Record<string, string[]> =
  ANGOLA_DIVISAO_ADMINISTRATIVA.reduce(
    (acc, prov) => {
      acc[prov.name] = prov.municipalities;
      return acc;
    },
    {} as Record<string, string[]>
  );

export function getProvinceOptionsWithLegacy(currentValue?: string): string[] {
  const trimmed = (currentValue || '').trim();
  if (trimmed && !ANGOLA_PROVINCES.includes(trimmed)) {
    return [trimmed, ...ANGOLA_PROVINCES];
  }
  return ANGOLA_PROVINCES;
}

export function getMunicipalitiesByProvince(province?: string): string[] {
  const key = (province || '').trim();
  if (!key) return [];
  if (key.toLowerCase() === 'cuando cubango') {
    const cubango = ANGOLA_MUNICIPALITIES_BY_PROVINCE['Cubango'] || [];
    const cuando = ANGOLA_MUNICIPALITIES_BY_PROVINCE['Cuando'] || [];
    return [...cubango, ...cuando].sort((a, b) => a.localeCompare(b, 'pt'));
  }
  const exact = ANGOLA_MUNICIPALITIES_BY_PROVINCE[key];
  if (exact) return exact;
  const matched = ANGOLA_DIVISAO_ADMINISTRATIVA.find(
    (p) => p.name.toLowerCase() === key.toLowerCase()
  );
  return matched ? matched.municipalities : [];
}

export function getAllAngolaMunicipalities(): Array<{ municipality: string; province: string }> {
  return ANGOLA_DIVISAO_ADMINISTRATIVA.flatMap((prov) =>
    prov.municipalities.map((mun) => ({
      municipality: mun,
      province: prov.name
    }))
  );
}

export function findProvinceByMunicipality(municipality?: string): string | undefined {
  const target = (municipality || '').trim().toLowerCase();
  if (!target) return undefined;
  for (const prov of ANGOLA_DIVISAO_ADMINISTRATIVA) {
    if (prov.municipalities.some((m) => m.toLowerCase() === target)) {
      return prov.name;
    }
  }
  if (target === 'luanda') return 'Luanda';
  return undefined;
}
