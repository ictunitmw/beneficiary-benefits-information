
import {
  RefreshCw,
} from "lucide-react";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

import { supabase } from "../lib/supabase";

import {
  gnDivisions,
  benefitOptions,
} from "../data/gnDivisions";

type Beneficiary = {
  id: number;
  full_name: string;
  nic: string;
  phone: string;
  gn_division: string;
  home_address: string;
  benefits: string[];
  expected_benefits: string[] | null;
  livestock: string[];
  other_benefits: string | null;
  received_date: string;
  providing_organization: string;
  created_at: string;
  created_by: string;
};

type Props = {
  refreshKey: number;
};

export default function Dashboard({ refreshKey }: Props) {
  const [records, setRecords] = useState<Beneficiary[]>([]);

  // Dashboard filters
  const [gn, setGn] = useState("");
  const [year, setYear] = useState("");
  const [period, setPeriod] = useState("");

  // Benefit filters
  const [benefit, setBenefit] = useState("");
  const [expectedBenefit, setExpectedBenefit] = useState("");

  // Loading and error states
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [downloadingPDF, setDownloadingPDF] = useState(false);

  // PDF content reference
  const pdfContentRef = useRef<HTMLElement>(null);

  // ==========================================
  // LOAD RECORDS FROM SUPABASE
  // ==========================================

  useEffect(() => {
    let isActive = true;

    async function loadRecords() {
      setLoading(true);
      setError("");

      try {
        const { data, error: fetchError } = await supabase
          .from("beneficiaries")
          .select("*")
          .order("received_date", {
            ascending: false,
          });

        if (fetchError) {
          throw fetchError;
        }

        if (isActive) {
          setRecords((data ?? []) as Beneficiary[]);
        }
      } catch (err) {
        console.error("Dashboard loading error:", err);

        if (isActive) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load beneficiary details."
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    void loadRecords();

    return () => {
      isActive = false;
    };
  }, [refreshKey]);

  // ==========================================
  // AVAILABLE YEARS
  // ==========================================

  const years = useMemo(() => {
    return [
      ...new Set(
        records
          .map((record) => record.received_date)
          .filter(Boolean)
          .map((date) => date.slice(0, 4))
      ),
    ].sort((a, b) => b.localeCompare(a));
  }, [records]);

  // ==========================================
  // FILTER BENEFICIARY RECORDS
  // ==========================================

  const filtered = useMemo(() => {
    return records.filter((record) => {
      const receivedDate = record.received_date;

      if (!receivedDate) {
        return false;
      }

      const month = Number(receivedDate.slice(5, 7));
      const quarter = Math.ceil(month / 3);
      const half = month <= 6 ? "H1" : "H2";

      const matchesGn =
        !gn || record.gn_division === gn;

      const matchesYear =
        !year || receivedDate.startsWith(year);

      const matchesPeriod =
        !period ||
        (period === "Q1" && quarter === 1) ||
        (period === "Q2" && quarter === 2) ||
        (period === "Q3" && quarter === 3) ||
        (period === "Q4" && quarter === 4) ||
        (period === "H1" && half === "H1") ||
        (period === "H2" && half === "H2");

      const matchesBenefit =
        !benefit ||
        (record.benefits ?? []).includes(benefit);

      const matchesExpectedBenefit =
        !expectedBenefit ||
        (record.expected_benefits ?? []).includes(
          expectedBenefit
        );

      return (
        matchesGn &&
        matchesYear &&
        matchesPeriod &&
        matchesBenefit &&
        matchesExpectedBenefit
      );
    });
  }, [
    records,
    gn,
    year,
    period,
    benefit,
    expectedBenefit,
  ]);

  // ==========================================
  // GN DIVISION SUMMARY
  // ==========================================

  const gnSummary = useMemo(() => {
    return gnDivisions
      .map((name) => ({
        name,
        count: filtered.filter(
          (record) => record.gn_division === name
        ).length,
      }))
      .filter((item) => item.count > 0);
  }, [filtered]);

  // ==========================================
  // RECEIVED BENEFIT SUMMARY
  // ==========================================

  const benefitSummary = useMemo(() => {
    return benefitOptions
      .map((name) => ({
        name,
        count: filtered.filter((record) =>
          (record.benefits ?? []).includes(name)
        ).length,
      }))
      .filter((item) => item.count > 0);
  }, [filtered]);

  // ==========================================
  // EXPECTED BENEFIT SUMMARY
  // ==========================================

  const expectedBenefitSummary = useMemo(() => {
    return benefitOptions
      .map((name) => ({
        name,
        count: filtered.filter((record) =>
          (record.expected_benefits ?? []).includes(name)
        ).length,
      }))
      .filter((item) => item.count > 0);
  }, [filtered]);

  // ==========================================
  // RESET FILTERS
  // ==========================================

  function resetFilters() {
    setGn("");
    setYear("");
    setPeriod("");
    setBenefit("");
    setExpectedBenefit("");
  }

  // ==========================================
  // PRINT DASHBOARD
  // ==========================================

  function handlePrint() {
    if (
      loading ||
      error ||
      filtered.length === 0 ||
      downloadingPDF
    ) {
      return;
    }

    window.print();
  }

  // ==========================================
  // DOWNLOAD PDF
  // ==========================================

  async function handleDownloadPDF() {
    if (
      loading ||
      error ||
      filtered.length === 0 ||
      downloadingPDF ||
      !pdfContentRef.current
    ) {
      return;
    }

    setDownloadingPDF(true);

    try {
      const element = pdfContentRef.current;

      if ("fonts" in document) {
        await document.fonts.ready;
      }

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#F8F6FB",
        logging: false,
        ignoreElements: (el) =>
          el.classList.contains("no-print"),
      });

      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });

      const margin = 8;

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();

      const usableWidth = pageWidth - margin * 2;
      const usableHeight = pageHeight - margin * 2;

      const pageCanvasHeight =
        (usableHeight / usableWidth) * canvas.width;

      const pageCount = Math.ceil(
        canvas.height / pageCanvasHeight
      );

      for (let page = 0; page < pageCount; page++) {
        const sourceY = page * pageCanvasHeight;

        const sliceHeight = Math.min(
          pageCanvasHeight,
          canvas.height - sourceY
        );

        const pageCanvas = document.createElement("canvas");

        pageCanvas.width = canvas.width;
        pageCanvas.height = Math.ceil(sliceHeight);

        const context = pageCanvas.getContext("2d");

        if (!context) {
          throw new Error("Could not create PDF canvas.");
        }

        context.fillStyle = "#FFFFFF";

        context.fillRect(
          0,
          0,
          pageCanvas.width,
          pageCanvas.height
        );

        context.drawImage(
          canvas,
          0,
          sourceY,
          canvas.width,
          sliceHeight,
          0,
          0,
          canvas.width,
          sliceHeight
        );

        if (page > 0) {
          pdf.addPage("a4", "landscape");
        }

        const imageHeight =
          (pageCanvas.height * usableWidth) / canvas.width;

        pdf.addImage(
          pageCanvas.toDataURL("image/jpeg", 0.95),
          "JPEG",
          margin,
          margin,
          usableWidth,
          Math.min(imageHeight, usableHeight)
        );
      }

      const today = new Date().toISOString().slice(0, 10);

      pdf.save(`Beneficiary_Dashboard_${today}.pdf`);

    } catch (err) {
      console.error("PDF download failed:", err);

      window.alert(
        "Unable to download PDF. Please try again."
      );
    } finally {
      setDownloadingPDF(false);
    }
  }

  // ==========================================
  // DISABLE ACTION BUTTONS
  // ==========================================

  const actionsDisabled =
    loading ||
    Boolean(error) ||
    filtered.length === 0 ||
    downloadingPDF;

  // ==========================================
  
  // ==========================================
  // DASHBOARD UI
  // ==========================================

  return (
    <section
      className="page dashboard-page"
      ref={pdfContentRef}
    >

      {/* DASHBOARD-ONLY COLOUR AND FONT STYLES */}

      <style>{`
        .dashboard-page {
          background: #cfbcecb6;
          color: #2D2433;
          font-family: "Noto Sans Tamil", "Latha", Arial, sans-serif;
          padding: 24px;
          
        }

        .dashboard-page h2 {
          color: #32104A;
          font-weight: 700;
        }

        .dashboard-page h3 {
          color: #5B2C83;
          font-weight: 700;
        }

        .dashboard-page p {
          color: #4B4352;
        }

        .dashboard-page .dashboard-filter-card {
          background: #FFFFFF;
          border: 1px solid #D9CDE5;
          border-top: 4px solid #D4AF37;
          border-radius: 8px;
          padding: 20px;
          margin: 18px 0 22px;
          box-shadow: 0 3px 10px rgba(50, 16, 74, 0.05);
        }

        .dashboard-page .filter-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
          margin-bottom: 15px;
        }

        .dashboard-page .filter-heading h2 {
          margin-bottom: 0;
          color: #19022c;
        }

        .dashboard-page .filters label {
          color: #32104A;
          font-weight: 600;
        }

        .dashboard-page .filters select {
          background: #cfbcecb6;
          color: #2D2433;
          border: 1px solid #D9CDE5;
          border-radius: 5px;
          padding: 10px;
          margin-top: 5px;
        }

        .dashboard-page .filters select:focus {
          outline: 2px solid #5B2C83;
          outline-offset: 1px;
          border-color: #5B2C83;
        }

        /* SUMMARY CARDS */

        .dashboard-page .summary-card {
          background: #ffffff;
          border: 1px solid #D9CDE5;
          border-left: 4px solid #D4AF37;
          border-radius: 7px;
          padding: 20px;
          box-shadow: 0 3px 10px rgba(50, 16, 74, 0.05);
        }

        .dashboard-page .summary-card span {
          color: #655E6D;
          font-size: 14px;
          font-weight: 500;
        }

        .dashboard-page .summary-card strong {
          color: #5B2C83;
          font-size: 25px;
          font-weight: 700;
          overflow-wrap: anywhere;
        }

        .dashboard-page .summary-card .summary-benefit {
          font-size: 20px;
        }

        /* DASHBOARD TABLES */

        .dashboard-page .dashboard-section {
          margin-top: 24px;
        }

        .dashboard-page .dashboard-section h3 {
          margin-bottom: 14px;
          color: #45024b;
          font-size: 19px;
        }

        .dashboard-page .table-wrap {
          background: #FFFFFF;
          border: 1px solid #D9CDE5;
          border-radius: 6px;
          overflow-x: auto;
        }

        .dashboard-page .dashboard-table {
          width: 100%;
          border-collapse: collapse;
          background: #FFFFFF;
        }

        .dashboard-page .dashboard-table th {
          background: #32104A;
          color: #FFFFFF;
          font-weight: 600;
          padding: 12px;
          border: 1px solid #D9CDE5;
          text-align: left;
        }

        .dashboard-page .dashboard-table td {
          background: #FFFFFF;
          color: #2D2433;
          padding: 11px 12px;
          border: 1px solid #D9CDE5;
          vertical-align: top;
        }

        .dashboard-page .dashboard-table tbody tr:nth-child(even) td {
          background: #F8F5FB;
        }

        .dashboard-page .dashboard-table tbody tr:hover td {
          background: #F0EAF6;
        }

        .dashboard-page .dashboard-table td strong {
          color: #5B2C83;
        }
          /* RESET FILTER BUTTON */

.dashboard-page .dashboard-reset-button {
  background-color: #06a814;
  color: #FFFFFF;
  border: 1px solid #D4AF37;
  border-radius: 5px;
}

.dashboard-page .dashboard-reset-button:hover {
  background-color: #70409A;
  color: #FFFFFF;
}

        /* EMPTY STATE */

        .dashboard-page .dashboard-empty {
          background: #FFFFFF;
          border: 1px solid #D9CDE5;
          border-left: 4px solid #D4AF37;
          border-radius: 7px;
          padding: 24px;
          text-align: center;
          margin-top: 20px;
        }

        .dashboard-page .dashboard-empty h3 {
          color: #32104A;
        }

        .dashboard-page .dashboard-empty p {
          color: #655E6D;
        }

        .dashboard-page .dashboard-message {
          color: #5B2C83;
          font-weight: 600;
        }

        .dashboard-page .error-message {
          color: #B42318;
          background: #FDECEA;
          border-left: 4px solid #B42318;
          padding: 10px 14px;
          border-radius: 4px;
        }

        /* MOBILE VIEW */

        @media (max-width: 768px) {
          .dashboard-page {
            padding: 14px;
          }

          .dashboard-page .dashboard-filter-card {
            padding: 14px;
          }

          .dashboard-page .filters {
            grid-template-columns: 1fr;
          }

          .dashboard-page .summary-cards {
            grid-template-columns: 1fr;
          }

          .dashboard-page .dashboard-section h3 {
            font-size: 16px;
          }

          .dashboard-page .dashboard-table {
            min-width: 650px;
          }
        }

        /* PRINT VIEW */

        @media print {
          .dashboard-page {
            background: #FFFFFF !important;
            color: #000000 !important;
          }

          .dashboard-page .dashboard-filter-card {
            display: none !important;
          }

          .dashboard-page .dashboard-section h3 {
            color: #32104A !important;
          }

          .dashboard-page .dashboard-table th {
            background: #32104A !important;
            color: #FFFFFF !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

          .dashboard-page .dashboard-table td {
            color: #000000 !important;
          }

          .dashboard-page .summary-card {
            background: #FFFFFF !important;
            box-shadow: none !important;
          }
        }
      `}</style>

      {/* PRINT AND PDF BUTTONS - SAME AS BENEFICIARY RECORDS */}

      <div className="page-actions no-print">

        <button
          type="button"
          onClick={handlePrint}
          disabled={actionsDisabled}
        >
          Print
        </button>

        <button
          type="button"
          onClick={handleDownloadPDF}
          disabled={actionsDisabled}
        >
          {downloadingPDF
            ? "PDF is preparing..."
            : "Download PDF"}
        </button>

      </div>

      {/* DASHBOARD HEADING */}

      <div className="filter-heading">
        <h2>Dashboard</h2>
      </div>

      {/* DASHBOARD FILTERS */}

      <div className="dashboard-filter-card no-print">

        <div className="filter-heading">

          <div>
            <h2></h2>
          </div>

          <button
            type="button"
            className="dashboard-reset-button"
            onClick={resetFilters}
            title="Reset all filters"
          >
            <RefreshCw size={17} />
            Reset
          </button>

        </div>

        <div className="filters dashboard-filters">

          {/* GN DIVISION */}

          <label>
            கிராமசேவகர் பிரிவு

            <select
              value={gn}
              onChange={(event) => setGn(event.target.value)}
            >
              <option value="">
                அனைத்துப் பிரிவுகளும்
              </option>

              {gnDivisions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          {/* YEAR */}

          <label>
            ஆண்டு

            <select
              value={year}
              onChange={(event) => setYear(event.target.value)}
            >
              <option value="">
                அனைத்து ஆண்டுகளும்
              </option>

              {years.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          {/* QUARTER / HALF YEAR */}

          <label>
            காலாண்டு / அரையாண்டு

            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              <option value="">
                அனைத்துக் காலங்களும்
              </option>

              <option value="Q1">
                முதலாம் காலாண்டு (Q1)
              </option>

              <option value="Q2">
                இரண்டாம் காலாண்டு (Q2)
              </option>

              <option value="Q3">
                மூன்றாம் காலாண்டு (Q3)
              </option>

              <option value="Q4">
                நான்காம் காலாண்டு (Q4)
              </option>

              <option value="H1">
                முதலாம் அரையாண்டு (H1)
              </option>

              <option value="H2">
                இரண்டாம் அரையாண்டு (H2)
              </option>
            </select>
          </label>

          {/* RECEIVED BENEFIT */}

          <label>
            பெற்ற நன்மை

            <select
              value={benefit}
              onChange={(event) => setBenefit(event.target.value)}
            >
              <option value="">
                அனைத்து நன்மைகளும்
              </option>

              {benefitOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          {/* EXPECTED BENEFIT */}

          <label>
            பெற எதிர்பார்க்கும் நன்மை

            <select
              value={expectedBenefit}
              onChange={(event) =>
                setExpectedBenefit(event.target.value)
              }
            >
              <option value="">
                அனைத்து எதிர்பார்க்கும் நன்மைகளும்
              </option>

              {benefitOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

        </div>
      </div>

      {/* LOADING MESSAGE */}

      {loading && (
        <p
          role="status"
          className="dashboard-message"
        >
          விபரங்கள் ஏற்றப்படுகின்றன...
        </p>
      )}

      {/* ERROR MESSAGE */}

      {error && (
        <p
          className="error-message"
          role="alert"
        >
          Dashboard விபரங்களைப் பெற முடியவில்லை: {error}
        </p>
      )}

      {/* FILTERED DASHBOARD */}

      {!loading && !error && (
        <>
          {filtered.length === 0 ? (

            <div className="dashboard-empty">

              <h3>பதிவுகள் எதுவும் இல்லை</h3>

              <p>
                தெரிவுசெய்யப்பட்ட வடிகட்டிகளுக்கு பொருத்தமான
                பயனாளிப் பதிவுகள் இல்லை.
              </p>

              

            </div>

          ) : (

            <>

              {/* SUMMARY CARDS */}

              <div className="summary-cards dashboard-summary-cards">

                <article className="summary-card">
                  <span>பயனாளிப் பதிவுகள்</span>
                  <strong>{filtered.length}</strong>
                </article>

                <article className="summary-card">
                  <span>தெரிவுசெய்த பெற்ற நன்மை</span>

                  <strong className="summary-benefit">
                    {benefit || "அனைத்தும்"}
                  </strong>
                </article>

                <article className="summary-card">
                  <span>தெரிவுசெய்த எதிர்பார்க்கும் நன்மை</span>

                  <strong className="summary-benefit">
                    {expectedBenefit || "அனைத்தும்"}
                  </strong>
                </article>

              </div>

              {/* GN DIVISION SUMMARY */}

              <div className="dashboard-section">

                <h3>
                  <center>கிராமசேவகர் பிரிவு வாரியான சுருக்கம்</center>
                </h3>

                <div className="table-wrap">

                  <table className="dashboard-table">

                    <thead>
                      <tr>
                        <th>கிராமசேவகர் பிரிவு</th>
                        <th>பதிவுகளின் எண்ணிக்கை</th>
                      </tr>
                    </thead>

                    <tbody>
                      {gnSummary.map((item) => (
                        <tr key={item.name}>
                          <td>{item.name}</td>
                          <td>
                            <strong>{item.count}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>

                  </table>

                </div>
              </div>

              {/* RECEIVED BENEFIT SUMMARY */}

              <div className="dashboard-section">

                <h3>
                  <center>பெற்ற நன்மை வாரியான சுருக்கம்</center>
                </h3>

                <div className="table-wrap">

                  <table className="dashboard-table">

                    <thead>
                      <tr>
                        <th>பெற்ற நன்மையின் வகை</th>
                        <th>பதிவுகளின் எண்ணிக்கை</th>
                      </tr>
                    </thead>

                    <tbody>
                      {benefitSummary.map((item) => (
                        <tr key={item.name}>
                          <td>{item.name}</td>
                          <td>
                            <strong>{item.count}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>

                  </table>

                </div>
              </div>

              {/* EXPECTED BENEFIT SUMMARY */}

              <div className="dashboard-section">

                <h3>
                  <center>பெற எதிர்பார்க்கும் நன்மை வாரியான சுருக்கம்</center>
                </h3>

                <div className="table-wrap">

                  <table className="dashboard-table">

                    <thead>
                      <tr>
                        <th>எதிர்பார்க்கும் நன்மையின் வகை</th>
                        <th>பதிவுகளின் எண்ணிக்கை</th>
                      </tr>
                    </thead>

                    <tbody>
                      {expectedBenefitSummary.map((item) => (
                        <tr key={item.name}>
                          <td>{item.name}</td>
                          <td>
                            <strong>{item.count}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>

                  </table>

                </div>
              </div>

              {/* BENEFICIARY RECORDS */}

              <div className="dashboard-section">

                <h3>
                  <center>பயனாளிகளின் பதிவுகள்</center>
                </h3>

                <div className="table-wrap">

                  <table className="dashboard-table">

                    <thead>
                      <tr>
                        <th>இல.</th>
                        <th>பயனாளியின் பெயர்</th>
                        <th>கிராமசேவகர் பிரிவு</th>
                        <th>பெற்ற நன்மைகள்</th>
                        <th>பெற எதிர்பார்க்கும் நன்மைகள்</th>
                        <th>பெற்ற திகதி</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filtered.map((record, index) => (
                        <tr key={record.id}>

                          <td>{index + 1}</td>

                          <td>{record.full_name}</td>

                          <td>{record.gn_division}</td>

                          <td>
                            {[
                              ...(record.benefits ?? []),
                              ...(record.other_benefits
                                ? [record.other_benefits]
                                : []),
                            ].join(", ") || "-"}
                          </td>

                          <td>
                            {(record.expected_benefits ?? []).join(", ") || "-"}
                          </td>

                          <td>
                            {record.received_date}
                          </td>

                        </tr>
                      ))}
                    </tbody>

                  </table>

                </div>
              </div>

            </>
          )}
        </>
      )}

    </section>
  );
}

