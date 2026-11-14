// Interactive island recreated from design reference pages/Auth.dc.html.
// The class mirrors the reference's Component (state + renderVals); markup is unchanged.
import { Component, Fragment } from 'preact';
import Logo from './Logo.jsx';
// TODO(backend): accounts are not built yet (Hub/Advisory client login) — see internal/Backend Readiness Spec.

export default class AuthPage extends Component {
  state = { isSignup: false };

  renderVals() {
    const isSignup = this.state.isSignup;
    return {
      isSignup,
      mode: isSignup
        ? { title: 'Create your account', subtitle: 'For institutional clients of Advisory, Research and Intelligence Hub.', cta: 'Sign up' }
        : { title: 'Welcome back', subtitle: 'Log in to your aipolicy account.', cta: 'Log in' },
      loginBg: isSignup ? 'transparent' : '#161A22',
      loginColor: isSignup ? '#161A22' : '#F6F3EC',
      signupBg: isSignup ? '#161A22' : 'transparent',
      signupColor: isSignup ? '#F6F3EC' : '#161A22',
      setLogin: () => this.setState({ isSignup: false }),
      setSignup: () => this.setState({ isSignup: true }),
      // The reference navigated to Account.dc.html; signed-in pages are not built yet, so this is a no-op.
      submitAuth: (e) => { e.preventDefault(); },
    };
  }

  render() {
    const v = this.renderVals();

    return (
<Fragment>
<div>{" "}
  

  

  <section style="max-width:440px; margin:0 auto; padding:100px 32px 140px;">{" "}
    <Logo size={40} showWordmark={false} />{" "}
    <h1 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:32px; margin:24px 0 8px;">{v.mode?.title}</h1>{" "}
    <p style="font-size:15px; color:#4A4F5C; margin:0 0 32px;">{v.mode?.subtitle}</p>{" "}

    <div style="display:flex; border:1px solid #DCD6C8; margin-bottom:28px;">{" "}
      <button type="button" aria-pressed={!v.isSignup} onClick={v.setLogin} style={`flex:1; padding:12px; font-family:'Sora'; font-size:14px; font-weight:700; border:none; cursor:pointer; background:${v.loginBg ?? ""}; color:${v.loginColor ?? ""};`}>Log in</button>{" "}
      <button type="button" aria-pressed={v.isSignup} onClick={v.setSignup} style={`flex:1; padding:12px; font-family:'Sora'; font-size:14px; font-weight:700; border:none; cursor:pointer; background:${v.signupBg ?? ""}; color:${v.signupColor ?? ""};`}>Sign up</button>{" "}
    </div>{" "}

    <form style="display:flex; flex-direction:column; gap:16px;" onSubmit={v.submitAuth}>{" "}
      {(v.isSignup) && (<Fragment>{" "}
        <div>{" "}
          <label for="a-1" style="font-size:13px; font-weight:600; display:block; margin-bottom:6px;">Organisation</label>{" "}
          <input id="a-1" type="text" style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8;" />{" "}
        </div>{" "}
      </Fragment>)}{" "}
      <div>{" "}
        <label for="a-2" style="font-size:13px; font-weight:600; display:block; margin-bottom:6px;">Email</label>{" "}
        <input id="a-2" type="email" style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8;" />{" "}
      </div>{" "}
      <div>{" "}
        <label for="a-3" style="font-size:13px; font-weight:600; display:block; margin-bottom:6px;">Password</label>{" "}
        <input id="a-3" type="password" style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8;" />{" "}
      </div>{" "}
      <button type="submit" style="font-family:'Sora'; font-size:15px; font-weight:700; padding:15px; background:#161A22; color:#F6F3EC; border:none; cursor:pointer; margin-top:8px;">{v.mode?.cta}</button>{" "}
    </form>{" "}
    <p style="font-size:14px; color:#4A4F5C; margin-top:24px; text-align:center;">Institutional access for Advisory, Research and Intelligence Hub clients. Registry reporting never requires an account.</p>{" "}
  </section>{" "}

  
</div>
</Fragment>
    );
  }
}
