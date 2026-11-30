"use client";
import { useCallback, useEffect, useState } from "react";
import { DateInput, Toast, useToast } from "@/components/ui";
import { fmtDate, todayDate } from "@/lib/format";
import api from "@/lib/api";

export default function PersonsPage() {
  const { message, show: showToast } = useToast();
  const [persons, setPersons] = useState([]);
  const [showInactive, setShowInactive] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(null);
  const [availableIds, setAvailableIds] = useState([]);
  const [reusedIds, setReusedIds] = useState([]);
  const [form, setForm] = useState({
    custom_id: "",
    name: "",
    mobile: "",
    address: "",
    joined_date: todayDate()
  });

  const loadPersons = useCallback(async () => {
    const res = await api.call("persons:all");
    setPersons(res || []);
  }, []);

  const loadAvailableIds = useCallback(async () => {
    const allPersons = await api.call("persons:all");

    const usedIds = new Set(
      (allPersons || [])
        .filter((p) => p.is_active === 1)
        .map((p) => p.custom_id)
    );

    const freeIds = [];
    for (let i = 1; i <= 500; i++) {
      if (!usedIds.has(i)) {
        freeIds.push(i);
      }
    }

    setAvailableIds(freeIds);

    const previouslyUsedIds = new Set(
      (allPersons || [])
        .filter((p) => p.is_active === 0)
        .map((p) => p.custom_id)
    );

    setReusedIds(freeIds.filter((id) => previouslyUsedIds.has(id)));
  }, []);

  useEffect(() => {
    loadPersons();
    loadAvailableIds();
  }, [loadPersons, loadAvailableIds]);

  const displayPersons = showInactive
    ? persons
    : persons.filter((p) => p.is_active === 1);

  const handleReactivate = async (person) => {
    const confirmed = window.confirm(
      `क्र. ${person.custom_id} — ${person.name} ` +
      "यांना पुन्हा सक्रिय करायचे आहे का?"
    );
    if (!confirmed) return;

    const result = await api.call("person:update", {
      ...person,
      is_active: 1
    });
    if (result?.ok !== false) {
      await loadPersons();
      await loadAvailableIds();
      showToast(`✓ ${person.name} पुन्हा सक्रिय केले`);
    }
  };

  const save = async () => {
    if (!form.custom_id || !form.name?.trim()) {
      showToast("क्रमांक आणि नाव भरा");
      return;
    }
    const result = await api.call("person:add", {
      ...form,
      custom_id: Number(form.custom_id)
    });
    if (result?.ok === false) {
      showToast("हा क्रमांक आधीच वापरात आहे");
      return;
    }
    showToast("यशस्वीरित्या जतन केले");
    setForm({
      custom_id: "",
      name: "",
      mobile: "",
      address: "",
      joined_date: todayDate()
    });
    await loadPersons();
    await loadAvailableIds();
  };

  return (
    <div className="space-y-4">
      <Toast message={message} />

      <div className="card" style={{ padding: 16 }}>
        <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>
          नवीन व्यक्ती
        </h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
            gap: 12
          }}
        >
          <div>
            <label style={{ fontSize: 12, color: "#555" }}>
              क्रमांक निवडा
            </label>
            <select
              value={form.custom_id}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  custom_id: e.target.value ? Number(e.target.value) : ""
                }))
              }
              style={{
                width: "100%",
                padding: "10px",
                border: "1px solid #ddd",
                borderRadius: 8,
                fontSize: 13,
                marginTop: 4,
                background: "white"
              }}
            >
              <option value="">-- क्रमांक निवडा --</option>
              {availableIds.map((id) => (
                <option key={id} value={id}>
                  {reusedIds.includes(id)
                    ? `क्र. ${id} ♻ (पुनर्वापर)`
                    : `क्र. ${id} (नवीन)`}
                </option>
              ))}
            </select>

            {form.custom_id && reusedIds.includes(Number(form.custom_id)) && (
              <div
                style={{
                  marginTop: 6,
                  padding: "8px 10px",
                  background: "#FFF8E1",
                  border: "1px solid #FFE082",
                  borderRadius: 6,
                  fontSize: 12,
                  color: "#F57F17"
                }}
              >
                ♻ हा क्रमांक आधी वापरला होता.
                जुने हिशोब archive मध्ये सुरक्षित आहेत.
                नवीन व्यक्तीचे हिशोब वेगळे सुरू होतील.
              </div>
            )}
          </div>

          <div>
            <label style={{ fontSize: 12, color: "#555" }}>नाव</label>
            <input
              className="input"
              style={{ marginTop: 4 }}
              placeholder="नाव"
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, color: "#555" }}>मोबाइल</label>
            <input
              className="input"
              style={{ marginTop: 4 }}
              placeholder="मोबाइल"
              value={form.mobile}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  mobile: e.target.value.replace(/\D/g, "")
                }))
              }
            />
          </div>

          <div>
            <label style={{ fontSize: 12, color: "#555" }}>पत्ता</label>
            <input
              className="input"
              style={{ marginTop: 4 }}
              placeholder="पत्ता"
              value={form.address}
              onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, color: "#555" }}>सामील तारीख</label>
            <DateInput
              className="input"
              style={{ marginTop: 4 }}
              value={form.joined_date}
              onChange={(joined_date) =>
                setForm((prev) => ({ ...prev, joined_date }))
              }
            />
          </div>

          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button className="btn" style={{ width: "100%" }} onClick={save}>
              नवीन व्यक्ती जतन करा
            </button>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 16 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12
          }}
        >
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>व्यक्ती यादी</h3>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 13,
              cursor: "pointer",
              color: "#666"
            }}
          >
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
            />
            निष्क्रिय व्यक्ती दाखवा
          </label>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr>
              <th>ID</th>
              <th>नाव</th>
              <th>मोबाइल</th>
              <th>स्थिती</th>
              <th>शेवटचा हिशोब</th>
              <th>कृती</th>
            </tr>
          </thead>
          <tbody>
            {displayPersons.map((person) => (
              <tr
                key={person.id}
                style={{
                  opacity: person.is_active === 1 ? 1 : 0.5,
                  background: person.is_active === 1 ? "white" : "#fafafa"
                }}
              >
                <td>{person.custom_id}</td>
                <td>{person.name}</td>
                <td>{person.mobile || "-"}</td>
                <td>{person.is_active === 1 ? "सक्रिय" : "निष्क्रिय"}</td>
                <td>{fmtDate(person.last_settlement)}</td>
                <td>
                  {person.is_active === 1 ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeactivate(person)}
                      style={{
                        padding: "5px 10px",
                        background: "#FFEBEE",
                        color: "#C62828",
                        border: "1px solid #FFCDD2",
                        borderRadius: 6,
                        cursor: "pointer",
                        fontSize: 12,
                        fontWeight: 500
                      }}
                    >
                      निष्क्रिय करा
                    </button>
                  ) : (
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <span
                        style={{
                          padding: "4px 8px",
                          background: "#f5f5f5",
                          color: "#999",
                          borderRadius: 6,
                          fontSize: 11
                        }}
                      >
                        निष्क्रिय
                      </span>
                      <button
                        type="button"
                        onClick={() => handleReactivate(person)}
                        style={{
                          padding: "5px 10px",
                          background: "#E8F5E9",
                          color: "#2E7D32",
                          border: "1px solid #C8E6C9",
                          borderRadius: 6,
                          cursor: "pointer",
                          fontSize: 12
                        }}
                      >
                        पुन्हा सक्रिय
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {confirmDeactivate && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000
          }}
        >
          <div
            style={{
              background: "white",
              borderRadius: 14,
              padding: 24,
              maxWidth: 380,
              width: "90%",
              borderLeft: "5px solid #C62828"
            }}
          >
            <div style={{ fontSize: 32, textAlign: "center" }}>⚠️</div>
            <h3
              style={{
                textAlign: "center",
                color: "#C62828",
                margin: "8px 0"
              }}
            >
              व्यक्ती निष्क्रिय करायची?
            </h3>

            <div
              style={{
                background: "#FFF3E0",
                borderRadius: 8,
                padding: "12px 14px",
                margin: "12px 0",
                fontSize: 13,
                lineHeight: 1.8
              }}
            >
              <strong style={{ color: "#E65100" }}>
                ⚠️ हे होईल:
              </strong>
              <br />
              • <strong>{confirmDeactivate?.name}</strong> यांचा सर्व डेटा archive होईल
              <br />
              • क्र. <strong>{confirmDeactivate?.custom_id}</strong> नवीन व्यक्तीला देता येईल
              <br />
              • नवीन व्यक्तीला{" "}
              <strong style={{ color: "#C62828" }}>
                जुना इतिहास दिसणार नाही
              </strong>{" "}
              ✅
              <br />
              • जुना डेटा archive मध्ये सुरक्षित राहील
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
              <button
                type="button"
                onClick={async () => {
                  const person = confirmDeactivate;
                  const result = await api.call(
                    "person:deactivate",
                    person.custom_id
                  );
                  if (result?.ok) {
                    setConfirmDeactivate(null);
                    await loadPersons();
                    await loadAvailableIds();
                    showToast(
                      `✓ ${person.name} archive झाले. ` +
                      `क्र. ${person.custom_id} आता उपलब्ध आहे. ` +
                      `नवीन व्यक्तीला जुना डेटा दिसणार नाही.`
                    );
                  } else {
                    showToast("⚠ " + (result?.error || "Error"));
                  }
                }}
                style={{
                  flex: 1,
                  padding: "11px",
                  background: "#C62828",
                  color: "white",
                  border: "none",
                  borderRadius: 8,
                  cursor: "pointer",
                  fontSize: 13,
                  fontWeight: 500
                }}
              >
                हो, निष्क्रिय करा
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeactivate(null)}
                style={{
                  flex: 1,
                  padding: "11px",
                  background: "#f5f5f5",
                  border: "1px solid #ddd",
                  borderRadius: 8,
                  cursor: "pointer",
                  fontSize: 13
                }}
              >
                रद्द करा
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
