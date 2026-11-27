import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const KEY_ROUTES = [
  '/',
  '/login',
  '/directorio',
  '/panel/recepcion',
  '/panel/medico',
  '/panel/paciente',
  '/teleconsulta/room-nuble-2026',
  '/farmacia/validar',
  '/privacidad/arco',
];

for (const route of KEY_ROUTES) {
  test(`WCAG 2.1 AA sin violaciones criticas ni serias en ${route}`, async ({ page }) => {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await page.locator('main').waitFor({ state: 'visible' });

    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    const blockingViolations = accessibilityScanResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );

    expect(
      blockingViolations,
      `Violaciones WCAG detectadas en ${route}: ${JSON.stringify(blockingViolations, null, 2)}`
    ).toEqual([]);
  });
}

test('Flujo de reserva atomica maneja HTTP 409 Conflict sin perder datos y permite reservar otro bloque', async ({
  page,
}) => {
  await page.goto('/directorio', { waitUntil: 'domcontentloaded' });
  await page.locator('article').first().waitFor({ state: 'visible' });

  const firstDoctorCard = page.locator('article').first();
  const slotButtons = firstDoctorCard.locator('button');
  await expect(slotButtons.first()).toBeVisible();

  // Selecciona el segundo bloque que simula HTTP 409 Conflict
  await slotButtons.nth(1).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  await dialog.getByLabel('RUT del paciente').fill('18.452.901-7');
  await dialog.getByLabel('Correo electronico').fill('camila.vargas@nuble.cl');
  await dialog.getByRole('button', { name: 'Bloquear horario' }).click();

  await expect(dialog.getByRole('alert')).toContainText('acaba de ser tomado');
  // Verifica que el formulario preserva RUT y correo tras el conflicto
  await expect(dialog.getByLabel('RUT del paciente')).toHaveValue('18.452.901-7');
  await expect(dialog.getByLabel('Correo electronico')).toHaveValue('camila.vargas@nuble.cl');

  // Cambia al primer bloque disponible y adquiere lock de 10 minutos
  await dialog.locator('form button[type="button"]').first().click();
  await dialog.getByRole('button', { name: 'Bloquear horario' }).click();

  await expect(dialog).toContainText('Horario Reservado Exclusivamente para Ti');
  await expect(dialog).toContainText('Pagar en Flow / Webpay Plus');
});
