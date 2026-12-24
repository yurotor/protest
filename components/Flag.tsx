/** Drawn rather than an emoji: Windows shows flag emoji as the letters "IL". */
export function Flag() {
  return (
    <svg className="flag" viewBox="0 0 220 160" aria-hidden="true">
      <path fill="#fff" d="M0 0h220v160H0z" />
      <path fill="#0038b8" d="M0 15h220v25H0zM0 120h220v25H0z" />
      <path
        fill="none"
        stroke="#0038b8"
        strokeWidth="5.5"
        d="M110 52.9 133.5 93.6H86.5zM110 107.1 86.5 66.4H133.5z"
      />
    </svg>
  );
}
