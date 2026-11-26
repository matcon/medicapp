#!/usr/bin/env python3
import os, json, datetime
import pandas as pd

CARPETA = "resultados_tdd"
os.makedirs(CARPETA, exist_ok=True)


class GuardTDD:
    def __init__(self, proyecto="MedicApp", modo="nuevo", cobertura_min=0.85):
        self.proyecto = proyecto
        self.modo = modo
        self.cobertura_min = cobertura_min
        self.eventos = []

    def registrar(self, id_item, fase, tests_fn, cobertura=0.0, nota=""):
        fase = fase.upper()
        ok, fail = 0, 0
        for _, fn in tests_fn.items():
            try:
                fn()
                ok += 1
            except Exception:
                fail += 1
        valido = (fail > 0) if fase == "RED" else (fail == 0)
        self.eventos.append({"id_item": id_item, "fase": fase, "ok": ok, "fail": fail, "cobertura": cobertura, "valido": valido, "nota": nota})

    def consolidar(self):
        df = pd.DataFrame(self.eventos)
        df.to_csv(os.path.join(CARPETA, "bitacora_tdd.csv"), index=False)
        errores = []
        for item, g in df.groupby("id_item", sort=False):
            fases = list(g["fase"])
            if "RED" not in fases or "GREEN" not in fases:
                errores.append(f"{item}: requiere al menos RED y GREEN.")
            elif fases.index("RED") > fases.index("GREEN"):
                errores.append(f"{item}: GREEN no puede preceder a RED.")
            if not g["valido"].all():
                errores.append(f"{item}: fase invalida en resultados de test.")
            if float(g["cobertura"].iloc[-1]) < self.cobertura_min:
                errores.append(f"{item}: cobertura inferior a {self.cobertura_min:.0%}.")
        veredicto = "APROBADO" if not errores else "RECHAZADO"
        manifiesto = {"proyecto": self.proyecto, "modo": self.modo, "veredicto": veredicto, "errores": errores, "timestamp_utc": datetime.datetime.now(datetime.timezone.utc).isoformat()}
        with open(os.path.join(CARPETA, "manifiesto_tdd.json"), "w", encoding="utf-8") as f:
            json.dump(manifiesto, f, ensure_ascii=False, indent=2)
        print(f"TDD {self.proyecto} [{self.modo}]: {veredicto}")
        return manifiesto


if __name__ == "__main__":
    g = GuardTDD()
    g.registrar("ITEM-01", "RED", {"t1": lambda: (_ for _ in ()).throw(AssertionError("fallo esperado"))}, cobertura=0.2, nota="Fallo inicial")
    g.registrar("ITEM-01", "GREEN", {"t1": lambda: None}, cobertura=0.88, nota="Implementacion minima")
    g.registrar("ITEM-01", "REFACTOR", {"t1": lambda: None}, cobertura=0.92, nota="Refactor limpio")
    g.consolidar()
