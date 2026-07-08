"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createRegistrationSchema } from "@/lib/validation";
import { isInFuture } from "@/lib/date";
import { getFirstTouchAttribution, getLastTouchAttribution } from "@/lib/analytics/attribution";
import { track, mirrorToCapi, readCookie } from "@/lib/analytics/track";
import { ANALYTICS_EVENT } from "@/lib/analytics/events";
import type { EventDetail, RegistrationConfirmation } from "@/types";

interface RegistrationPanelProps {
  event: EventDetail;
  onRegistered: (confirmation: RegistrationConfirmation) => void;
}

interface FieldValues {
  name: string;
  email: string;
  phone: string;
  city: string;
}

const EMPTY_FIELDS: FieldValues = { name: "", email: "", phone: "", city: "" };

export function RegistrationPanel({ event, onRegistered }: RegistrationPanelProps) {
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [fields, setFields] = useState<FieldValues>(EMPTY_FIELDS);
  const [answers, setAnswers] = useState<Record<string, string | boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const hasFiredBeginRegistration = useRef(false);

  const seatsAvailable = event.seatsRemaining === null || event.seatsRemaining > 0;
  const registrationsOpen = event.status === "published" && isInFuture(event.startsAt) && seatsAvailable;

  /** Fires once, on the visitor's first interaction with the form — GA4's `begin_registration`
   *  and its mapped Meta `Lead` event, mirrored to CAPI with the same `idempotencyKey`-derived
   *  eventId so the browser and server copies dedupe against each other. */
  function handleFirstInteraction() {
    if (hasFiredBeginRegistration.current) return;
    hasFiredBeginRegistration.current = true;
    const eventId = `lead_${idempotencyKey}`;
    track(ANALYTICS_EVENT.BEGIN_REGISTRATION, { eventId, params: { event_id: event.id } });
    mirrorToCapi("Lead", eventId, {});
  }

  function setField<K extends keyof FieldValues>(key: K, value: FieldValues[K]) {
    setFields((prev) => ({ ...prev, [key]: value }));
  }

  function validate(): boolean {
    const errors: Record<string, string> = {};

    const parsed = createRegistrationSchema
      .pick({ name: true, email: true, phone: true, city: true })
      .safeParse({ ...fields, city: fields.city || undefined });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !errors[key]) errors[key] = issue.message;
      }
    }

    for (const question of event.registrationQuestions) {
      if (!question.required) continue;
      const value = answers[question.id];
      if (value === undefined || value === "" || value === false) {
        errors[`question_${question.id}`] = `${question.label} is required`;
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(formEvent: React.FormEvent) {
    formEvent.preventDefault();
    if (isSubmitting || !validate()) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const lastTouch = getLastTouchAttribution();
      const firstTouch = getFirstTouchAttribution();
      const fbp = readCookie("_fbp");
      const fbc = readCookie("_fbc");

      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          idempotencyKey,
          name: fields.name,
          email: fields.email,
          phone: fields.phone,
          city: fields.city || undefined,
          answers,
          utm: { ...lastTouch, fbp, fbc },
          firstTouchUtm: firstTouch ? { ...firstTouch, fbp, fbc } : undefined,
        }),
      });

      const body = await response.json();
      if (!response.ok || body.error) {
        const error = new Error(body?.error?.message ?? "Registration failed. Please try again.");
        (error as Error & { code?: string }).code = body?.error?.code ?? "UNKNOWN";
        throw error;
      }

      const confirmation = body.data as RegistrationConfirmation;
      if (response.status === 200) {
        // An idempotent replay (the same submission retried) — not a fresh registration, and
        // deliberately not mirrored to Meta Pixel/CAPI again (see registration-flow.tsx).
        track(ANALYTICS_EVENT.DUPLICATE_REGISTRATION, { params: { event_id: event.id } });
      } else {
        track(ANALYTICS_EVENT.REGISTRATION_SUCCESS, {
          eventId: confirmation.registrationId,
          params: { event_id: event.id },
        });
        mirrorToCapi("CompleteRegistration", confirmation.registrationId, {
          phone: fields.phone,
          email: fields.email,
          name: fields.name,
          city: fields.city || undefined,
        });
      }

      onRegistered(confirmation);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Registration failed. Please try again.";
      const reason = (error as Error & { code?: string })?.code ?? "network_error";
      track(ANALYTICS_EVENT.REGISTRATION_FAILED, { params: { event_id: event.id, reason } });
      setSubmitError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!registrationsOpen) {
    return (
      <div id="register" className="rounded-2xl border border-border bg-card p-8 text-center">
        <h2 className="font-display text-xl font-semibold text-foreground">
          {!seatsAvailable ? "This event is full" : "Registration is closed"}
        </h2>
        <p className="mt-2 text-muted-foreground">
          {!seatsAvailable
            ? "All seats for this event have been claimed. Check back for future sessions."
            : "This event is no longer accepting new registrations."}
        </p>
      </div>
    );
  }

  return (
    <form
      id="register"
      onSubmit={handleSubmit}
      noValidate
      className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-[0_20px_60px_-30px_hsl(var(--primary)/0.35)] sm:p-8"
    >
      <div>
        <h2 className="font-display text-2xl font-semibold text-foreground">Reserve your seat</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {event.isFree
            ? "Free to attend."
            : event.priceAmount !== null
              ? `${event.priceCurrency ?? ""} ${event.priceAmount}`.trim()
              : null}
        </p>
      </div>

      {submitError && (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {submitError}
        </p>
      )}

      <div className="space-y-2">
        <Label htmlFor="reg-name" className="text-foreground">
          Full name
        </Label>
        <Input
          id="reg-name"
          value={fields.name}
          onChange={(e) => setField("name", e.target.value)}
          onFocus={handleFirstInteraction}
          autoComplete="name"
          aria-invalid={Boolean(fieldErrors.name)}
          aria-describedby={fieldErrors.name ? "reg-name-error" : undefined}
        />
        {fieldErrors.name && (
          <p id="reg-name-error" className="text-sm text-destructive">
            {fieldErrors.name}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="reg-email" className="text-foreground">
          Email address
        </Label>
        <Input
          id="reg-email"
          type="email"
          value={fields.email}
          onChange={(e) => setField("email", e.target.value)}
          autoComplete="email"
          aria-invalid={Boolean(fieldErrors.email)}
          aria-describedby={fieldErrors.email ? "reg-email-error" : undefined}
        />
        {fieldErrors.email && (
          <p id="reg-email-error" className="text-sm text-destructive">
            {fieldErrors.email}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="reg-phone" className="text-foreground">
          Phone number
        </Label>
        <Input
          id="reg-phone"
          type="tel"
          inputMode="numeric"
          value={fields.phone}
          onChange={(e) => setField("phone", e.target.value)}
          autoComplete="tel"
          placeholder="10-digit mobile number"
          aria-invalid={Boolean(fieldErrors.phone)}
          aria-describedby={fieldErrors.phone ? "reg-phone-error" : undefined}
        />
        {fieldErrors.phone && (
          <p id="reg-phone-error" className="text-sm text-destructive">
            {fieldErrors.phone}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="reg-city" className="text-foreground">
          City
        </Label>
        <Input
          id="reg-city"
          value={fields.city}
          onChange={(e) => setField("city", e.target.value)}
          autoComplete="address-level2"
          aria-invalid={Boolean(fieldErrors.city)}
          aria-describedby={fieldErrors.city ? "reg-city-error" : undefined}
        />
        {fieldErrors.city && (
          <p id="reg-city-error" className="text-sm text-destructive">
            {fieldErrors.city}
          </p>
        )}
      </div>

      {event.registrationQuestions.map((question) => {
        const errorId = `reg-q-${question.id}-error`;
        const error = fieldErrors[`question_${question.id}`];
        return (
          <div key={question.id} className="space-y-2">
            <Label htmlFor={`reg-q-${question.id}`} className="text-foreground">
              {question.label}
              {question.required && <span aria-hidden="true"> *</span>}
            </Label>
            {question.type === "boolean" ? (
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`reg-q-${question.id}`}
                  checked={Boolean(answers[question.id])}
                  onCheckedChange={(checked) => setAnswers((prev) => ({ ...prev, [question.id]: checked === true }))}
                  aria-describedby={error ? errorId : undefined}
                />
              </div>
            ) : question.type === "select" ? (
              <Select
                value={typeof answers[question.id] === "string" ? (answers[question.id] as string) : undefined}
                onValueChange={(value) => setAnswers((prev) => ({ ...prev, [question.id]: value }))}
              >
                <SelectTrigger id={`reg-q-${question.id}`} aria-describedby={error ? errorId : undefined}>
                  <SelectValue placeholder="Select an option" />
                </SelectTrigger>
                <SelectContent>
                  {(question.options ?? []).map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                id={`reg-q-${question.id}`}
                value={typeof answers[question.id] === "string" ? (answers[question.id] as string) : ""}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [question.id]: e.target.value }))}
                aria-describedby={error ? errorId : undefined}
              />
            )}
            {error && (
              <p id={errorId} className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        );
      })}

      <Button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-xl bg-primary py-6 text-lg font-semibold text-primary-foreground hover:bg-primary/90"
      >
        {isSubmitting ? (
          <span className="flex items-center justify-center gap-2">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            Registering…
          </span>
        ) : (
          "Register Now"
        )}
      </Button>
    </form>
  );
}
