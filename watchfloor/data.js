const markets = [
  {"name":"3-Month Treasury","unit":"%","change":"bp","id":"DGS3MO","notes":["The annual yield on a three-month Treasury bill.","This short-term yield reflects current borrowing conditions and expectations about near-term Fed policy.","Compare with the 2-year and 10-year yields to see how rates differ across maturities."]},
  {
    "name": "2-Year Treasury",
    "unit": "%",
    "change": "bp",
    "id": "DGS2",
    "notes": [
      "The annual yield on U.S. government debt due in two years.",
      "A lower yield can mean investors expect the Fed to lower short-term rates. Demand for safer assets can also pull yields down.",
      "The yield reflects expected short-term rates over two years plus compensation for interest rate risk. One basis point is 0.01 percentage point."
    ]
  },
  {
    "name": "10-Year Treasury",
    "unit": "%",
    "change": "bp",
    "id": "DGS10",
    "notes": [
      "The annual yield on U.S. government debt due in ten years.",
      "This yield helps set borrowing costs for longer loans. It can fall when investors expect slower growth or lower inflation.",
      "Expected short rates and a term premium both contribute to this yield. A change in either can move the 10-year independently of the Fed’s current target."
    ]
  },
  {
    "name": "VIX",
    "unit": "",
    "change": "pts",
    "id": "VIXCLS",
    "notes": [
      "A measure of how much investors expect the S&P 500 to move over the next month.",
      "A higher reading means options prices imply bigger swings in stocks. It says nothing certain about which way stocks will move.",
      "The VIX expresses 30-day implied volatility at an annual rate. Dividing by the square root of 12 gives a rough monthly move in percent."
    ]
  },
  {
    "name": "SOFR",
    "unit": "%",
    "change": "bp",
    "id": "SOFR",
    "notes": [
      "The cost of borrowing cash overnight using Treasuries as collateral.",
      "When cash is in high demand, borrowers may pay more to get it. A single jump can be temporary.",
      "SOFR is a volume-weighted median rate for overnight Treasury repurchase transactions. Compare it with IORB on the same effective date."
    ]
  },
  {
    "name": "IORB",
    "unit": "%",
    "change": "bp",
    "id": "IORB",
    "notes": [
      "The interest the Fed pays eligible institutions on reserve balances.",
      "This gives eligible banks a benchmark for deciding whether lending cash elsewhere is worthwhile.",
      "Access and balance sheet costs vary by institution. IORB is a policy tool and does not impose a hard floor on SOFR."
    ]
  },
  {
    "name": "WTI crude oil",
    "unit": "$",
    "change": "%",
    "id": "DCOILWTICO",
    "notes": [
      "A U.S. benchmark for the price of a barrel of crude oil.",
      "Higher oil prices can raise fuel and freight costs. The effect on household prices varies.",
      "A supply disruption and a surge in global demand can both raise crude prices while implying different growth outlooks."
    ]
  },
  {
    "name": "Effective fed funds rate",
    "unit": "%",
    "change": "bp",
    "id": "DFF",
    "notes": [
      "The overnight rate for unsecured federal funds transactions.",
      "Compare this rate with SOFR to see how borrowing with Treasury collateral differs from unsecured borrowing.",
      "The New York Fed calculates the effective federal funds rate as a volume-weighted median."
    ]
  }
]
const jobsReport = {
 agency: 'Bureau of Labor Statistics', title: 'The Employment Situation',
 date: 'Dec 4, 2026', period: 'November 2026',
 url: 'https://www.bls.gov/news.release/archives/empsit_12042026.htm'
}
const reports = [
 {...jobsReport, indicator: 'Jobs added', value: '−6,000',
  description: 'Employers reported 6,000 fewer nonfarm payroll jobs than in October. BLS described employment as essentially unchanged. The figure comes from its survey of employers (Table B-1).'},
 {...jobsReport, indicator: 'Unemployment rate', value: '4.0%',
  description: 'Four in every hundred people in the labor force were unemployed. This reading comes from the household survey in the same report (Table A-1).'},
 {agency: 'Bureau of Labor Statistics', title: 'Consumer Price Index', indicator: 'Annual inflation', value: '3.7%',
  date: 'Dec 10, 2026', period: 'November 2026',
  url: 'https://www.bls.gov/news.release/archives/cpi_12102026.htm',
  description: 'The all-items CPI for urban consumers was 3.7% higher than a year earlier. This figure includes food and energy.'},
 {agency: 'Bureau of Economic Analysis', title: 'GDP (Second Estimate) and Corporate Profits', indicator: 'Real GDP growth', value: '4.3%',
  date: 'Nov 25, 2026', period: 'July–September 2026',
  url: 'https://www.bea.gov/news/2026/gdp-second-estimate-and-corporate-profits-3rd-quarter-2026',
  description: 'Inflation-adjusted output grew at a 4.3% annualized pace from the second quarter to the third. That is the growth rate if that quarter’s pace persisted for a year.'}
]
