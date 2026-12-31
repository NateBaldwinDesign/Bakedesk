import classes from './EmailFrame.module.css';

/** An email as customers see it. The sandbox keeps its links and any script from working. */
export function EmailFrame({ html }: { html: string }) {
  return <iframe className={classes.frame} title="Email preview" sandbox="" srcDoc={html} />;
}
