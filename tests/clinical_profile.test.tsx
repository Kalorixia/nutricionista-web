import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ClinicalProfileCard } from "@/components/modules/patients/ClinicalProfileCard"
import { patientsService } from "@/services/patients.service"
import { formatDate } from "@/utils/format"
import type { PerfilPaciente } from "@/types/patient"

vi.mock("@/services/patients.service", () => ({
  patientsService: {
    actualizarPerfil: vi.fn(),
    prescribirObjetivo: vi.fn(),
    catalogos: vi.fn(),
  },
}))
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

function perfil(overrides: Partial<PerfilPaciente> = {}): PerfilPaciente {
  return {
    id_paciente: 65,
    nombre: "Juan",
    apellido: "Validakis",
    fecha_nacimiento: "1996-01-01",
    sexo_biologico: "masculino",
    peso_kg: 53,
    altura_cm: 163,
    objetivo: {
      id: 1,
      codigo: "aumentar_masa_muscular",
      nombre: "Aumentar masa muscular",
    },
    nivel_actividad: { id: 2, nombre: "moderado" },
    calculo_nutricional: {
      version: "mifflin-v1",
      edad: 30,
      tmb_kcal: 1400,
      get_kcal: 2100,
      get_objetivo_kcal: 2044,
      proteinas_g: 106,
      grasas_g: 57,
      carbohidratos_g: 243,
      hidratacion_ml: 1855,
    },
    condiciones_medicas: [],
    restricciones_alimentarias: [
      {
        id_paciente_restriccion: 31,
        id_restriccion: 6,
        tipo: "aversion",
        nombre: "Pescado",
        detalle: null,
        created_at: "2026-10-12T14:05:00Z",
        cargada_por: "paciente",
      },
    ],
    onboarding_completado: true,
    ...overrides,
  }
}

const CATALOGOS = {
  objetivos: [
    {
      id: 1,
      codigo: "aumentar_masa_muscular",
      nombre: "Aumentar masa muscular",
    },
    { id: 3, codigo: "mantener_peso", nombre: "Mantener el peso" },
  ],
  niveles_actividad: [
    { id: 2, nombre: "moderado" },
    { id: 3, nombre: "intenso" },
  ],
  condiciones_medicas: [
    { id: 1, nombre: "Celiaquía" },
    { id: 2, nombre: "Diabetes" },
  ],
  restricciones_alimentarias: [
    { id: 4, nombre: "Lactosa" },
    { id: 6, nombre: "Pescado" },
  ],
  ingredientes: [
    { id: 101, nombre: "Sésamo" },
    { id: 102, nombre: "Salmón" },
    { id: 103, nombre: "Maní" },
    // Doce ficticios que coinciden con "fruta": más de los diez que entran a
    // la vista del menú.
    ...Array.from({ length: 12 }, (_, indice) => ({
      id: 201 + indice,
      nombre: `Fruta ficticia ${String(indice + 1).padStart(2, "0")}`,
    })),
  ],
}

type Usuario = ReturnType<typeof userEvent.setup>

const buscador = () => screen.getByLabelText("Grupo o ingrediente")

/** Textos de las opciones que muestra el menú del buscador. */
const opciones = () =>
  screen.queryAllByRole("option").map((option) => option.textContent)

/** Escribe en el buscador (vacío) y devuelve los textos de las opciones. */
async function buscar(user: Usuario, texto: string) {
  await user.clear(buscador())
  await user.type(buscador(), texto)
  return opciones()
}

/** Busca y elige la opción con ese nombre. */
async function elegir(user: Usuario, texto: string, opcion: string) {
  await buscar(user, texto)
  await user.click(await screen.findByRole("option", { name: opcion }))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(patientsService.catalogos).mockResolvedValue(CATALOGOS)
})

describe("Perfil clínico editable por el profesional", () => {
  it("deja corregir un peso mal cargado en el onboarding", async () => {
    const user = userEvent.setup()
    const actualizado = perfil({ peso_kg: 58 })
    vi.mocked(patientsService.actualizarPerfil).mockResolvedValue(actualizado)
    const onChange = vi.fn()
    render(<ClinicalProfileCard perfil={perfil()} onChange={onChange} />)

    await user.click(screen.getByRole("button", { name: /Editar datos/ }))
    const peso = await screen.findByLabelText("Peso (kg)")
    await user.clear(peso)
    await user.type(peso, "58")
    await user.click(screen.getByRole("button", { name: "Guardar" }))

    await waitFor(() =>
      expect(patientsService.actualizarPerfil).toHaveBeenCalledWith(
        65,
        expect.objectContaining({ peso_kg: 58 })
      )
    )
    expect(onChange).toHaveBeenCalledWith(actualizado)
  })

  it("muestra el objetivo como calculado cuando nadie lo prescribió", () => {
    render(<ClinicalProfileCard perfil={perfil()} onChange={vi.fn()} />)
    expect(screen.getByText(/se calculan automáticamente/)).toBeTruthy()
    expect(screen.queryByText("prescrito")).toBeNull()
  })

  it("muestra la leyenda de que los datos se pueden modificar", () => {
    render(<ClinicalProfileCard perfil={perfil()} onChange={vi.fn()} />)
    expect(
      screen.getByText(
        "Recuerda: Los datos nutricionales se calculan automáticamente en función de la información proporcionada por el paciente. Sin embargo, pueden modificarse manualmente según las necesidades y el criterio profesional."
      )
    ).toBeTruthy()
  })

  it("muestra lo prescrito sin rótulo y muestra al lado lo que sugeriría la fórmula", () => {
    render(
      <ClinicalProfileCard
        perfil={perfil({
          calculo_nutricional: {
            ...perfil().calculo_nutricional!,
            get_objetivo_kcal: 2400,
            prescrito_por_profesional: ["get_objetivo_kcal"],
            calculado: { get_objetivo_kcal: 2044 },
          },
        })}
        onChange={vi.fn()}
      />
    )
    expect(screen.getByText("2400 kcal")).toBeTruthy()
    expect(screen.queryByText("prescrito")).toBeNull()
    expect(screen.getByText(/la fórmula sugiere 2044 kcal/)).toBeTruthy()
    expect(screen.queryByText(/aunque el paciente cambie su peso/)).toBeNull()
  })

  it("prescribe un objetivo y lo borra con el campo vacío", async () => {
    const user = userEvent.setup()
    vi.mocked(patientsService.prescribirObjetivo).mockResolvedValue(perfil())
    render(<ClinicalProfileCard perfil={perfil()} onChange={vi.fn()} />)

    await user.click(screen.getByRole("button", { name: "Editar" }))
    const kcal = screen.getByLabelText("Energía diaria (kcal)")
    await user.clear(kcal)
    await user.type(kcal, "2400")
    await user.click(screen.getByRole("button", { name: "Guardar" }))
    await waitFor(() =>
      expect(patientsService.prescribirObjetivo).toHaveBeenCalledWith(65, {
        get_objetivo_kcal: 2400,
      })
    )

    await user.click(screen.getByRole("button", { name: "Editar" }))
    await user.clear(screen.getByLabelText("Energía diaria (kcal)"))
    await user.click(screen.getByRole("button", { name: "Guardar" }))
    await waitFor(() =>
      expect(patientsService.prescribirObjetivo).toHaveBeenLastCalledWith(
        65,
        {}
      )
    )
  })

  it("avisa si el paciente no tiene datos para calcular", () => {
    render(
      <ClinicalProfileCard
        perfil={perfil({ calculo_nutricional: null })}
        onChange={vi.fn()}
      />
    )
    expect(screen.getByText(/Faltan datos físicos/)).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull()
  })

  it("con un objetivo propio y sin energía, muestra el objetivo y deja prescribirla", async () => {
    const user = userEvent.setup()
    vi.mocked(patientsService.prescribirObjetivo).mockResolvedValue(perfil())
    render(
      <ClinicalProfileCard
        perfil={perfil({
          objetivo: null,
          objetivo_personalizado: "Preparar una maratón",
          calculo_nutricional: null,
        })}
        onChange={vi.fn()}
      />
    )
    expect(screen.getByText("Otro: Preparar una maratón")).toBeTruthy()
    expect(
      screen.getByText(/objetivo propio, que no tiene fórmula/)
    ).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Editar" }))
    await user.type(screen.getByLabelText("Energía diaria (kcal)"), "2600")
    await user.click(screen.getByRole("button", { name: /Guardar/ }))
    await waitFor(() =>
      expect(patientsService.prescribirObjetivo).toHaveBeenCalledWith(65, {
        get_objetivo_kcal: 2600,
      })
    )
  })

  it("edita lo clínico completo sin tocar nombre ni fecha de nacimiento", async () => {
    const user = userEvent.setup()
    vi.mocked(patientsService.actualizarPerfil).mockResolvedValue(perfil())
    render(
      <ClinicalProfileCard
        perfil={perfil({
          condiciones_medicas: [
            {
              id_paciente_condicion: 7,
              id_condicion: 2,
              nombre: "Diabetes",
              detalle: "tipo 2",
              created_at: "2026-10-12T14:05:00Z",
              cargada_por: "nutricionista",
            },
            {
              id_paciente_condicion: 8,
              id_condicion: null,
              nombre: "Gota",
              detalle: null,
              created_at: "2026-10-12T14:05:00Z",
              cargada_por: null,
            },
          ],
          restricciones_alimentarias: [
            {
              id_paciente_restriccion: 31,
              id_restriccion: 6,
              tipo: "aversion",
              nombre: "Pescado",
              detalle: null,
              created_at: "2026-10-12T14:05:00Z",
              cargada_por: "paciente",
            },
          ],
        })}
        onChange={vi.fn()}
      />
    )
    await user.click(screen.getByRole("button", { name: /Editar datos/ }))
    await user.selectOptions(
      await screen.findByLabelText("Sexo biológico"),
      "femenino"
    )
    await user.selectOptions(screen.getByLabelText("Actividad"), "3")
    await user.selectOptions(screen.getByLabelText("Objetivo"), "otro")
    await user.type(
      screen.getByLabelText("Objetivo propio"),
      "Preparar una maratón"
    )
    await user.click(screen.getByRole("checkbox", { name: "Celiaquía" }))
    const tipo = screen.getByLabelText("Tipo de restricción")
    await elegir(user, "sesamo", "Sésamo")
    await user.selectOptions(tipo, "alergia")
    await user.click(
      screen.getByRole("button", { name: /Agregar restricción/ })
    )
    await elegir(user, "lac", "Lactosa")
    await user.selectOptions(tipo, "intolerancia")
    await user.click(
      screen.getByRole("button", { name: /Agregar restricción/ })
    )
    await user.click(screen.getByRole("button", { name: "Guardar" }))

    await waitFor(() =>
      expect(patientsService.actualizarPerfil).toHaveBeenCalled()
    )
    const cambios = vi.mocked(patientsService.actualizarPerfil).mock.calls[0][1]
    expect(cambios).toMatchObject({
      sexo_biologico: "femenino",
      id_nivel_actividad: 3,
      objetivo_personalizado: "Preparar una maratón",
    })
    expect(cambios).not.toHaveProperty("fecha_nacimiento")
    expect(cambios).not.toHaveProperty("id_objetivo")
    // La condición propia y el detalle de la del catálogo se conservan.
    expect(cambios.condiciones_medicas).toEqual([
      { id_condicion: 2, detalle: "tipo 2" },
      { id_condicion: 1 },
      { nombre_personalizado: "Gota" },
    ])
    expect(cambios.restricciones_alimentarias).toEqual([
      { id_restriccion: 6, tipo: "aversion" },
      { id_ingrediente: 101, tipo: "alergia" },
      { id_restriccion: 4, tipo: "intolerancia" },
    ])
  })

  it("reenvía un ingrediente puntual con su tipo y su detalle, sin texto libre", async () => {
    const user = userEvent.setup()
    vi.mocked(patientsService.actualizarPerfil).mockResolvedValue(perfil())
    render(
      <ClinicalProfileCard
        perfil={perfil({
          restricciones_alimentarias: [
            {
              id_paciente_restriccion: 32,
              id_restriccion: null,
              id_ingrediente: 102,
              tipo: "aversion",
              nombre: "Salmón",
              detalle: "crudo",
              created_at: "2026-10-12T14:05:00Z",
              cargada_por: "paciente",
            },
          ],
        })}
        onChange={vi.fn()}
      />
    )
    await user.click(screen.getByRole("button", { name: /Editar datos/ }))
    expect(await screen.findByText("aversion: Salmón (crudo)")).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Guardar" }))

    await waitFor(() =>
      expect(patientsService.actualizarPerfil).toHaveBeenCalled()
    )
    const cambios = vi.mocked(patientsService.actualizarPerfil).mock.calls[0][1]
    expect(cambios.restricciones_alimentarias).toEqual([
      { id_ingrediente: 102, tipo: "aversion", detalle: "crudo" },
    ])
    expect(JSON.stringify(cambios)).not.toMatch(
      /nombre_personalizado|tipo_personalizado/
    )
  })

  it("no ofrece en el buscador lo que ya está elegido", async () => {
    const user = userEvent.setup()
    render(<ClinicalProfileCard perfil={perfil()} onChange={vi.fn()} />)
    await user.click(screen.getByRole("button", { name: /Editar datos/ }))
    await screen.findByLabelText("Grupo o ingrediente")
    // Pescado ya está cargado como aversión.
    expect(await buscar(user, "pesca")).toEqual([])
    expect(screen.getByText("Sin resultados")).toBeTruthy()
    expect(await buscar(user, "s")).toEqual(["Lactosa", "Sésamo", "Salmón"])

    await elegir(user, "salm", "Salmón")
    expect(
      (buscador() as HTMLInputElement).value,
      "el buscador muestra lo elegido"
    ).toBe("Salmón")
    await user.click(
      screen.getByRole("button", { name: /Agregar restricción/ })
    )
    expect(screen.getByText("alergia: Salmón")).toBeTruthy()
    expect(
      (buscador() as HTMLInputElement).value,
      "después de agregar, el buscador se vacía"
    ).toBe("")
    expect(await buscar(user, "s")).toEqual(["Lactosa", "Sésamo"])
    // Con el menú abierto, el resto de la página queda oculto a lectores.
    await user.keyboard("{Escape}")
    expect(
      (
        screen.getByRole("button", {
          name: /Agregar restricción/,
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true)
  })

  it("busca sin distinguir mayúsculas ni acentos, y separa grupos de ingredientes", async () => {
    const user = userEvent.setup()
    render(<ClinicalProfileCard perfil={perfil()} onChange={vi.fn()} />)
    await user.click(screen.getByRole("button", { name: /Editar datos/ }))
    await screen.findByLabelText("Grupo o ingrediente")

    expect(await buscar(user, "mani")).toEqual(["Maní"])
    expect(await buscar(user, "SALMON")).toEqual(["Salmón"])

    await buscar(user, "a")
    const grupos = screen.getByRole("group", { name: "Grupos de alimentos" })
    const ingredientes = screen.getByRole("group", { name: "Ingredientes" })
    expect(
      within(grupos)
        .getAllByRole("option")
        .map((option) => option.textContent)
    ).toEqual(["Lactosa"])
    expect(
      within(ingredientes).getByRole("option", { name: "Maní" })
    ).toBeTruthy()
  })

  it("renderiza todas las coincidencias en un menú de alto máximo con scroll", async () => {
    const user = userEvent.setup()
    render(<ClinicalProfileCard perfil={perfil()} onChange={vi.fn()} />)
    await user.click(screen.getByRole("button", { name: /Editar datos/ }))
    await screen.findByLabelText("Grupo o ingrediente")

    const encontradas = await buscar(user, "fruta")
    expect(encontradas).toHaveLength(12)
    expect(encontradas.at(-1)).toBe("Fruta ficticia 12")
    expect(screen.queryByText(/Seguí escribiendo/)).toBeNull()
    // El alto es el de diez opciones de 2.25rem; el resto, con scroll.
    const lista = screen.getByRole("listbox")
    expect(lista.className).toContain("max-h-[min(calc(10*2.25rem)")
    expect(lista.className).toContain("overflow-y-auto")
  })

  it("se usa con teclado: la opción resaltada se lleva a la vista y Enter la elige", async () => {
    const user = userEvent.setup()
    // jsdom no implementa scrollIntoView; el menú lo pide al resaltar.
    const scroll = vi.fn()
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scroll
    onTestFinished(() => {
      Element.prototype.scrollIntoView = original
    })
    vi.mocked(patientsService.actualizarPerfil).mockResolvedValue(perfil())
    render(<ClinicalProfileCard perfil={perfil()} onChange={vi.fn()} />)
    await user.click(screen.getByRole("button", { name: /Editar datos/ }))
    await screen.findByLabelText("Grupo o ingrediente")

    await buscar(user, "fruta")
    // La primera coincidencia ya queda resaltada al escribir (autoHighlight).
    for (let paso = 0; paso < 10; paso++) await user.keyboard("{ArrowDown}")
    await waitFor(() =>
      expect((scroll.mock.contexts.at(-1) as Element).textContent).toBe(
        "Fruta ficticia 11"
      )
    )
    await user.keyboard("{Enter}")
    expect((buscador() as HTMLInputElement).value).toBe("Fruta ficticia 11")
    await user.click(
      screen.getByRole("button", { name: /Agregar restricción/ })
    )
    await user.click(screen.getByRole("button", { name: "Guardar" }))
    await waitFor(() =>
      expect(patientsService.actualizarPerfil).toHaveBeenCalled()
    )
    expect(
      vi.mocked(patientsService.actualizarPerfil).mock.calls[0][1]
        .restricciones_alimentarias
    ).toEqual([
      { id_restriccion: 6, tipo: "aversion" },
      { id_ingrediente: 211, tipo: "alergia" },
    ])
  })

  it("Enter en el buscador elige la primera coincidencia y no guarda", async () => {
    const user = userEvent.setup()
    vi.mocked(patientsService.actualizarPerfil).mockResolvedValue(perfil())
    render(<ClinicalProfileCard perfil={perfil()} onChange={vi.fn()} />)
    await user.click(screen.getByRole("button", { name: /Editar datos/ }))
    await screen.findByLabelText("Grupo o ingrediente")

    await buscar(user, "mani")
    await user.keyboard("{Enter}")
    expect((buscador() as HTMLInputElement).value).toBe("Maní")
    // Elegir no agrega: sigue haciendo falta el botón.
    expect(screen.queryByText("alergia: Maní")).toBeNull()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(patientsService.actualizarPerfil).not.toHaveBeenCalled()
  })

  it("Enter sin coincidencias o con el buscador vacío no guarda", async () => {
    const user = userEvent.setup()
    vi.mocked(patientsService.actualizarPerfil).mockResolvedValue(perfil())
    render(<ClinicalProfileCard perfil={perfil()} onChange={vi.fn()} />)
    await user.click(screen.getByRole("button", { name: /Editar datos/ }))
    await screen.findByLabelText("Grupo o ingrediente")

    expect(await buscar(user, "zzz")).toEqual([])
    await user.keyboard("{Enter}")
    // Con el menú ya cerrado por el primer Enter, Base UI no intercepta.
    await user.keyboard("{Enter}")
    await user.clear(buscador())
    await user.keyboard("{Escape}")
    await user.keyboard("{Enter}")
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(patientsService.actualizarPerfil).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Guardar" })).toBeTruthy()
  })

  it("quitar un chip lo saca del cuerpo", async () => {
    const user = userEvent.setup()
    vi.mocked(patientsService.actualizarPerfil).mockResolvedValue(perfil())
    render(
      <ClinicalProfileCard
        perfil={perfil({
          restricciones_alimentarias: [
            {
              id_paciente_restriccion: 31,
              id_restriccion: 6,
              tipo: "aversion",
              nombre: "Pescado",
              detalle: null,
              created_at: "2026-10-12T14:05:00Z",
              cargada_por: "paciente",
            },
            {
              id_paciente_restriccion: 33,
              id_restriccion: null,
              id_ingrediente: 101,
              tipo: "alergia",
              nombre: "Sésamo",
              detalle: null,
              created_at: "2026-10-12T14:05:00Z",
              cargada_por: "paciente",
            },
          ],
        })}
        onChange={vi.fn()}
      />
    )
    await user.click(screen.getByRole("button", { name: /Editar datos/ }))
    await user.click(
      await screen.findByRole("button", { name: "Quitar restricción Pescado" })
    )
    expect(await buscar(user, "pescado")).toEqual(["Pescado"])
    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("button", { name: "Guardar" }))

    await waitFor(() =>
      expect(patientsService.actualizarPerfil).toHaveBeenCalled()
    )
    const cambios = vi.mocked(patientsService.actualizarPerfil).mock.calls[0][1]
    expect(cambios.restricciones_alimentarias).toEqual([
      { id_ingrediente: 101, tipo: "alergia" },
    ])
  })
})

describe("Autor y fecha de condiciones y restricciones", () => {
  const CREADA = "2026-10-12T14:05:00Z"
  const DESDE = "2026-10-05T14:05:00Z"

  const con_autoria = () =>
    perfil({
      condiciones_medicas: [
        {
          id_paciente_condicion: 7,
          id_condicion: 2,
          nombre: "Diabetes",
          detalle: "tipo 2",
          created_at: CREADA,
          cargada_por: "paciente",
        },
      ],
      restricciones_alimentarias: [
        {
          id_paciente_restriccion: 31,
          id_restriccion: 6,
          tipo: "aversion",
          nombre: "Pescado",
          detalle: null,
          created_at: CREADA,
          cargada_por: "nutricionista",
        },
        {
          id_paciente_restriccion: 32,
          id_restriccion: null,
          id_ingrediente: 101,
          tipo: "alergia",
          nombre: "Sésamo",
          detalle: null,
          created_at: DESDE,
          cargada_por: null,
        },
      ],
    })

  it("muestra junto a cada badge quién lo cargó y cuándo", () => {
    render(<ClinicalProfileCard perfil={con_autoria()} onChange={vi.fn()} />)

    const condiciones = screen.getByRole("list", {
      name: "Condiciones médicas activas",
    })
    const [condicion] = within(condiciones).getAllByRole("listitem")
    expect(condicion.textContent).toBe(
      `Diabetes: tipo 2Paciente · ${formatDate(CREADA)}`
    )

    const restricciones = screen.getByRole("list", {
      name: "Restricciones alimentarias activas",
    })
    const [pescado, sesamo] = within(restricciones).getAllByRole("listitem")
    expect(pescado.textContent).toBe(
      `aversion: PescadoNutricionista · ${formatDate(CREADA)}`
    )
    expect(sesamo.textContent).toBe(
      `alergia: SésamoOrigen desconocido · consta desde ${formatDate(DESDE)}`
    )
  })

  it("sin created_at (servidor anterior) muestra solo el badge", () => {
    const anterior = con_autoria()
    // Un servidor sin KAL-133-05 no manda los dos campos.
    const sin_autoria = (item: object) => {
      const { created_at, cargada_por, ...resto } = item as Record<
        string,
        unknown
      >
      void created_at
      void cargada_por
      return resto
    }
    render(
      <ClinicalProfileCard
        perfil={
          {
            ...anterior,
            condiciones_medicas: anterior.condiciones_medicas.map(sin_autoria),
            restricciones_alimentarias:
              anterior.restricciones_alimentarias.map(sin_autoria),
          } as unknown as PerfilPaciente
        }
        onChange={vi.fn()}
      />
    )

    const items = screen.getAllByRole("listitem")
    expect(items.map((item) => item.textContent)).toEqual([
      "Diabetes: tipo 2",
      "aversion: Pescado",
      "alergia: Sésamo",
    ])
    expect(screen.queryByText(/Invalid Date/)).toBeNull()
    expect(screen.queryByText(/Origen desconocido/)).toBeNull()
  })

  it("con las dos listas vacías no hay ninguna de las dos listas", () => {
    render(
      <ClinicalProfileCard
        perfil={perfil({
          condiciones_medicas: [],
          restricciones_alimentarias: [],
        })}
        onChange={vi.fn()}
      />
    )
    expect(screen.queryByRole("list")).toBeNull()
  })

  it("con solo condiciones no aparece el título de restricciones", () => {
    const completo = con_autoria()
    render(
      <ClinicalProfileCard
        perfil={{ ...completo, restricciones_alimentarias: [] }}
        onChange={vi.fn()}
      />
    )
    expect(screen.getByText("Condiciones médicas")).toBeTruthy()
    expect(screen.queryByText("Restricciones alimentarias")).toBeNull()
    expect(
      screen.queryByRole("list", { name: "Restricciones alimentarias activas" })
    ).toBeNull()
  })
})
