import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ParseKeys } from "i18next";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import { z } from "zod";
import { http } from "../api/http";
import type { MemberDetail } from "../api/types";
import { BsDateInput, todayIso } from "../components/BsDateInput";
import {
  Alert,
  Button,
  Card,
  Field,
  PageHeader,
  QueryBoundary,
  inputClass,
  useErrorText,
} from "../components/ui";

const required = "members.form.required";
const schema = z.object({
  fullName: z.string().trim().min(2, required),
  fullNameNe: z.string().trim(),
  gender: z.enum(["FEMALE", "MALE", "OTHER"]),
  dateOfBirth: z.string().min(1, "members.form.dateRequired"),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{7,20}$/, "members.form.phoneInvalid"),
  address: z.string().trim().min(2, required),
  citizenshipNo: z.string().trim().min(3, required),
  panNo: z
    .string()
    .trim()
    .regex(/^(\d{9})?$/, "members.form.panInvalid"),
  joinedOn: z.string().min(1, "members.form.dateRequired"),
  nominees: z
    .array(
      z.object({
        fullName: z.string().trim().min(1, required),
        relation: z.string().trim().min(1, required),
        phone: z
          .string()
          .trim()
          .regex(/^([0-9+\-\s]{7,20})?$/, "members.form.phoneInvalid"),
      }),
    )
    .max(5),
});
type FormValues = z.infer<typeof schema>;

const blank: FormValues = {
  fullName: "",
  fullNameNe: "",
  gender: "FEMALE",
  dateOfBirth: "",
  phone: "",
  address: "",
  citizenshipNo: "",
  panNo: "",
  joinedOn: todayIso(),
  nominees: [{ fullName: "", relation: "", phone: "" }],
};

function toForm(member: MemberDetail): FormValues {
  return {
    fullName: member.fullName,
    fullNameNe: member.fullNameNe ?? "",
    gender: member.gender,
    dateOfBirth: member.dateOfBirth,
    phone: member.phone,
    address: member.address,
    citizenshipNo: member.citizenshipNo,
    panNo: member.panNo ?? "",
    joinedOn: member.joinedOn,
    nominees: member.nominees.map((n) => ({
      fullName: n.fullName,
      relation: n.relation,
      phone: n.phone ?? "",
    })),
  };
}

function MemberForm({ initial, memberId }: { initial: FormValues; memberId?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const errorText = useErrorText();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: initial });
  const nominees = useFieldArray({ control, name: "nominees" });

  const save = useMutation({
    mutationFn: (values: FormValues) =>
      memberId
        ? http.patch<{ member: { id: string } }>(`/api/members/${memberId}`, values)
        : http.post<{ member: { id: string } }>("/api/members", values),
    onSuccess: async ({ member }) => {
      await client.invalidateQueries({ queryKey: ["members"] });
      await client.invalidateQueries({ queryKey: ["member", member.id] });
      void navigate(`/members/${member.id}`);
    },
  });

  const fieldError = (message?: string) => (message ? t(message as ParseKeys) : undefined);

  return (
    <form onSubmit={handleSubmit((values) => save.mutate(values))} noValidate className="space-y-6">
      <Card title={t("members.form.personal")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="fullName"
            label={t("members.form.fullName")}
            error={fieldError(errors.fullName?.message)}
          >
            <input
              id="fullName"
              className={inputClass}
              aria-invalid={errors.fullName ? true : undefined}
              {...register("fullName")}
            />
          </Field>
          <Field id="fullNameNe" label={t("members.form.fullNameNe")}>
            <input id="fullNameNe" lang="ne" className={inputClass} {...register("fullNameNe")} />
          </Field>
          <Field id="gender" label={t("members.form.gender")}>
            <select id="gender" className={inputClass} {...register("gender")}>
              <option value="FEMALE">{t("members.gender.FEMALE")}</option>
              <option value="MALE">{t("members.gender.MALE")}</option>
              <option value="OTHER">{t("members.gender.OTHER")}</option>
            </select>
          </Field>
          <Controller
            control={control}
            name="dateOfBirth"
            render={({ field }) => (
              <BsDateInput
                id="dateOfBirth"
                label={t("members.form.dateOfBirth")}
                value={field.value}
                onChange={field.onChange}
                error={fieldError(errors.dateOfBirth?.message)}
              />
            )}
          />
          <Field id="phone" label={t("members.phone")} error={fieldError(errors.phone?.message)}>
            <input
              id="phone"
              inputMode="tel"
              className={inputClass}
              aria-invalid={errors.phone ? true : undefined}
              {...register("phone")}
            />
          </Field>
          <Field
            id="address"
            label={t("members.address")}
            error={fieldError(errors.address?.message)}
          >
            <input
              id="address"
              className={inputClass}
              aria-invalid={errors.address ? true : undefined}
              {...register("address")}
            />
          </Field>
          <Field
            id="citizenshipNo"
            label={t("members.form.citizenshipNo")}
            error={fieldError(errors.citizenshipNo?.message)}
          >
            <input
              id="citizenshipNo"
              className={inputClass}
              aria-invalid={errors.citizenshipNo ? true : undefined}
              {...register("citizenshipNo")}
            />
          </Field>
          <Field
            id="panNo"
            label={t("members.form.panNo")}
            error={fieldError(errors.panNo?.message)}
            hint={t("members.form.panHint")}
          >
            <input
              id="panNo"
              inputMode="numeric"
              className={inputClass}
              aria-invalid={errors.panNo ? true : undefined}
              {...register("panNo")}
            />
          </Field>
          <Controller
            control={control}
            name="joinedOn"
            render={({ field }) => (
              <BsDateInput
                id="joinedOn"
                label={t("members.joined")}
                value={field.value}
                onChange={field.onChange}
                error={fieldError(errors.joinedOn?.message)}
              />
            )}
          />
        </div>
      </Card>

      <Card
        title={t("members.form.nominees")}
        actions={
          nominees.fields.length < 5 ? (
            <Button
              variant="secondary"
              onClick={() => nominees.append({ fullName: "", relation: "", phone: "" })}
            >
              {t("members.form.addNominee")}
            </Button>
          ) : undefined
        }
      >
        {nominees.fields.length === 0 && (
          <p className="text-sm text-slate-500">{t("members.form.noNominee")}</p>
        )}
        <div className="space-y-4">
          {nominees.fields.map((field, index) => (
            <div
              key={field.id}
              className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
            >
              <Field
                id={`nominee-${index}-name`}
                label={t("members.form.nomineeName")}
                error={fieldError(errors.nominees?.[index]?.fullName?.message)}
              >
                <input
                  id={`nominee-${index}-name`}
                  className={inputClass}
                  {...register(`nominees.${index}.fullName`)}
                />
              </Field>
              <Field
                id={`nominee-${index}-relation`}
                label={t("members.form.relation")}
                error={fieldError(errors.nominees?.[index]?.relation?.message)}
              >
                <input
                  id={`nominee-${index}-relation`}
                  className={inputClass}
                  {...register(`nominees.${index}.relation`)}
                />
              </Field>
              <Field
                id={`nominee-${index}-phone`}
                label={t("members.form.nomineePhone")}
                error={fieldError(errors.nominees?.[index]?.phone?.message)}
              >
                <input
                  id={`nominee-${index}-phone`}
                  className={inputClass}
                  {...register(`nominees.${index}.phone`)}
                />
              </Field>
              <Button variant="secondary" onClick={() => nominees.remove(index)}>
                {t("common.remove")}
              </Button>
            </div>
          ))}
        </div>
      </Card>

      {save.isError && <Alert tone="error">{errorText(save.error)}</Alert>}
      <div className="flex gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? t("common.saving") : t("common.save")}
        </Button>
        <Button variant="secondary" onClick={() => void navigate(-1)}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}

export default function MemberFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const member = useQuery({
    queryKey: ["member", id],
    queryFn: () => http.get<{ member: MemberDetail }>(`/api/members/${id}`).then((r) => r.member),
    enabled: Boolean(id),
  });

  return (
    <div className="max-w-4xl">
      <PageHeader title={id ? t("members.edit") : t("members.new")} />
      {id ? (
        <QueryBoundary query={member}>
          {(data) => <MemberForm initial={toForm(data)} memberId={id} />}
        </QueryBoundary>
      ) : (
        <MemberForm initial={blank} />
      )}
    </div>
  );
}
