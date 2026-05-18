"use client";
import { useEffect, useState } from "react";
import { Toast, useToast } from "@/components/ui";
import { todayDate } from "@/lib/format";
import api from "@/lib/api";

export default function PersonsPage() {
  const { message, show } = useToast();
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({ custom_id: "", name: "", mobile: "", address: "", joined_date: todayDate() });
  const load = () => api.call("persons:all").then((res) => setRows(res || []));
  useEffect(() => { load(); }, []);
  const save = async () => {
    await api.call("person:add", { ...form, custom_id: Number(form.custom_id) });
    show("यशस्वीरित्या जतन केले");
    setForm({ custom_id: "", name: "", mobile: "", address: "", joined_date: todayDate() });
    load();
  };
  const deactivate = async (id) => {
    if (!confirm("ही व्यक्ती निष्क्रिय करायची का? जुना डेटा संग्रहित राहील.")) return;
    await api.call("person:deactivate", id);
    load();
  };
  return <div className="space-y-4">
    <Toast message={message} />
    <div className="card grid grid-cols-6 gap-2">
      <input className="input" placeholder="ID" value={form.custom_id} onChange={(e) => setForm({ ...form, custom_id: e.target.value.replace(/\D/g, "") })} />
      <input className="input" placeholder="नाव" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <input className="input" placeholder="मोबाइल" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, "") })} />
      <input className="input" placeholder="पत्ता" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
      <input className="input" type="date" value={form.joined_date} onChange={(e) => setForm({ ...form, joined_date: e.target.value })} />
      <button className="btn" onClick={save}>नवीन व्यक्ती</button>
    </div>
    <div className="card">
      <table className="w-full text-sm"><thead><tr><th>ID</th><th>नाव</th><th>मोबाइल</th><th>स्थिती</th><th>शेवटचा हिशोब</th><th>कृती</th></tr></thead>
      <tbody>{rows.map((r, i) => <tr key={r.id} className={i % 2 ? "bg-[#f6f6f2]" : ""}><td>{r.custom_id}</td><td>{r.name}</td><td>{r.mobile}</td><td>{r.is_active ? "सक्रिय" : "निष्क्रिय"}</td><td>{r.last_settlement || "-"}</td><td>{r.is_active ? <button className="text-dueRed" onClick={() => deactivate(r.custom_id)}>निष्क्रिय</button> : "-"}</td></tr>)}</tbody>
      </table>
    </div>
  </div>;
}
