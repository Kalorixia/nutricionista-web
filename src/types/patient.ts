export type EstadoCodigo = "activo" | "usado" | "expirado" | "revocado"

export interface CodigoVinculacion {
  id_codigo: number
  codigo: string
  estado: EstadoCodigo
  fecha_creacion: string
  fecha_expiracion: string
  fecha_uso: string | null
}

export interface PacienteVinculado {
  id_paciente: number
  nombre: string
  apellido: string
  fecha_inicio: string
  foto_url: string | null
}

export interface PacienteDetalle {
  id_paciente: number
  nombre: string
  apellido: string
  fecha_nacimiento: string
  sexo_biologico: string
  peso_kg: number
  altura_cm: number
  objetivo: string
  nivel_actividad: string
  condiciones_medicas: string[]
  restricciones_alimentarias: string[]
  fecha_inicio: string
  foto_url: string | null
}

/** Objetivos nutricionales vigentes de un paciente. */
export interface CalculoNutricional {
  version: string
  edad: number
  tmb_kcal: number
  get_kcal: number
  get_objetivo_kcal: number
  proteinas_g: number
  grasas_g: number
  carbohidratos_g: number
  hidratacion_ml: number
  /** Campos que fijó el profesional: pisan el cálculo y sobreviven a un cambio de peso. */
  prescrito_por_profesional?: string[]
  /** Lo que la fórmula sugeriría para esos campos, para poder comparar. */
  calculado?: Record<string, number>
}

export interface CondicionPerfil {
  id_paciente_condicion: number
  /** Null cuando es una condición escrita a mano. */
  id_condicion?: number | null
  nombre: string
  detalle: string | null
  /** Cuándo se cargó; si `cargada_por` es null, desde cuándo consta. */
  created_at: string
  cargada_por: CargadaPor
}

export type TipoRestriccion = "alergia" | "intolerancia" | "aversion"

/**
 * Una restricción del paciente (KAL-40-06): un grupo de alimentos o un
 * ingrediente puntual, uno solo, y por qué lo evita (`tipo`).
 */
export interface RestriccionPerfil {
  id_paciente_restriccion: number
  /** Grupo de alimentos; null cuando es un ingrediente puntual. */
  id_restriccion?: number | null
  /** Ingrediente puntual; null cuando es un grupo de alimentos. */
  id_ingrediente?: number | null
  tipo: TipoRestriccion
  /** Nombre del grupo o del ingrediente. */
  nombre: string
  detalle: string | null
  /** Cuándo se cargó; si `cargada_por` es null, desde cuándo consta. */
  created_at: string
  cargada_por: CargadaPor
}

export interface OpcionRegistro {
  id: number
  nombre: string
  codigo?: string
  descripcion?: string | null
}

/** GET /pacientes/catalogos/registro: las opciones del perfil clínico. */
export interface CatalogosRegistro {
  objetivos: OpcionRegistro[]
  niveles_actividad: OpcionRegistro[]
  condiciones_medicas: OpcionRegistro[]
  /** Grupos de alimentos, por nombre; el `id` se manda como `id_restriccion`. */
  restricciones_alimentarias: OpcionRegistro[]
  /** Ingredientes, por nombre; el `id` se manda como `id_ingrediente`. */
  ingredientes: { id: number; nombre: string }[]
}

/**
 * Ítem de restricción que acepta el servidor: un grupo o un ingrediente, uno
 * solo, siempre con su tipo. Sin texto libre (KAL-40-06).
 */
export type RestriccionInput =
  | {
      id_restriccion: number
      id_ingrediente?: never
      tipo: TipoRestriccion
      detalle?: string
    }
  | {
      id_ingrediente: number
      id_restriccion?: never
      tipo: TipoRestriccion
      detalle?: string
    }

export interface PerfilPaciente {
  id_paciente: number
  nombre: string
  apellido: string
  fecha_nacimiento: string | null
  sexo_biologico: "femenino" | "masculino" | null
  peso_kg: number | null
  altura_cm: number | null
  objetivo: { id: number; codigo: string; nombre: string } | null
  /** Objetivo escrito por el paciente ("Otro"); excluyente con `objetivo`. */
  objetivo_personalizado?: string | null
  /** Gustos y hábitos opcionales (KAL-132-01); null si no respondió. */
  preferencias?: PreferenciasPaciente | null
  nivel_actividad: { id: number; nombre: string } | null
  calculo_nutricional: CalculoNutricional | null
  condiciones_medicas: CondicionPerfil[]
  restricciones_alimentarias: RestriccionPerfil[]
  onboarding_completado: boolean
}

/**
 * Lo que el nutricionista puede corregir (KAL-131-07). Nombre y fecha de
 * nacimiento no: el backend los rechaza con 422. Las listas reemplazan a las
 * guardadas.
 */
export interface ActualizarPerfilInput {
  peso_kg?: number
  altura_cm?: number
  sexo_biologico?: "femenino" | "masculino"
  id_objetivo?: number
  objetivo_personalizado?: string
  id_nivel_actividad?: number
  condiciones_medicas?: {
    id_condicion?: number
    nombre_personalizado?: string
    detalle?: string
  }[]
  restricciones_alimentarias?: RestriccionInput[]
}

/** Todo opcional: lo que se manda pisa el cálculo, el objeto vacío lo borra. */
export interface PrescribirObjetivoInput {
  get_objetivo_kcal?: number
  proteinas_g?: number
  grasas_g?: number
  carbohidratos_g?: number
}

export type TiempoCocina = "menos_15" | "15_30" | "30_60" | "mas_60"

/** Preferencias del paciente. Orientan al Copiloto; no son restricciones. */
export interface PreferenciasPaciente {
  le_gustan?: string[]
  prefiere_evitar?: string[]
  tiempo_cocina_semana?: TiempoCocina | null
  tiempo_cocina_fin_de_semana?: TiempoCocina | null
  habilidad_cocina?: "basica" | "intermedia" | "avanzada" | null
  comidas_fuera?: ("Desayuno" | "Almuerzo" | "Merienda" | "Cena")[]
  presupuesto?: "ajustado" | "medio" | "holgado" | null
  personas_hogar?: number | null
  comentarios?: string | null
}

/**
 * Quién registró una medición, originó un requerimiento o cargó una condición
 * o restricción; null = sin autor humano conocido.
 */
export type CargadaPor = "paciente" | "nutricionista" | null

/** Una medición física activa del paciente (KAL-40). */
export interface Medicion {
  id_medicion: number
  peso_kg: number | null
  altura_cm: number | null
  /** Fecha sin hora (`YYYY-MM-DD`): mostrarla con `formatDateOnly`. */
  fecha_medicion: string
  /** Cuándo se registró en el sistema, no cuándo se midió. */
  created_at: string
  /** Null si se cargó fuera del sistema (carga inicial del historial). */
  cargada_por: CargadaPor
}

/** Alta de una medición: peso y altura van los dos; sin fecha, es hoy UTC. */
export interface RegistrarMedicionInput {
  peso_kg: number
  altura_cm: number
  fecha_medicion?: string | null
}

/** Prescripción vigente cuando se calculó un requerimiento; null = no fijado. */
export interface ObjetivoPrescrito {
  get_objetivo_kcal?: number | null
  proteinas_g?: number | null
  grasas_g?: number | null
  carbohidratos_g?: number | null
}

/** Una versión del requerimiento nutricional del paciente, con su origen. */
export interface RequerimientoNutricional {
  id_requerimiento: number
  /** Lo que rigió: el cálculo con la prescripción aplicada. */
  resultado: CalculoNutricional
  /** Lo que dio la fórmula, antes de la prescripción. */
  calculo: CalculoNutricional
  objetivo_prescrito: ObjetivoPrescrito | null
  version_calculo: string
  /** Si no figura entre las mediciones activas, se dio de baja después. */
  id_medicion: number
  objetivo: { id: number; codigo: string; nombre: string } | null
  objetivo_personalizado?: string | null
  nivel_actividad: { id: number; nombre: string }
  created_at: string
  /** Null si no hubo autor humano: carga inicial o recálculo automático. */
  originado_por: CargadaPor
}

/** Nota clínica del nutricionista; el paciente no la ve. */
export interface Observacion {
  id_observacion: number
  texto: string
  created_at: string
  autor_nombre: string
  autor_apellido: string
  es_propia: boolean
}

export interface CrearObservacionInput {
  texto: string
}
