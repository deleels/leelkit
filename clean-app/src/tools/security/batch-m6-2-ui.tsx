import type { ToolComponentProps } from '../../types/tool';
import { lazyComponent } from '../../utils/lazy-component';

const DecryptFileView = lazyComponent(() => import('./m6-2-aes-ui').then((m) => m.DecryptFileView));
const DecryptTextView = lazyComponent(() => import('./m6-2-aes-ui').then((m) => m.DecryptTextView));
const EncryptFileView = lazyComponent(() => import('./m6-2-aes-ui').then((m) => m.EncryptFileView));
const EncryptTextView = lazyComponent(() => import('./m6-2-aes-ui').then((m) => m.EncryptTextView));
const ExifRemoverView = lazyComponent(() => import('./m6-2-exif-ui').then((m) => m.ExifRemoverView));
const ExifViewerView = lazyComponent(() => import('./m6-2-exif-ui').then((m) => m.ExifViewerView));
const FileHashView = lazyComponent(() => import('./m6-2-inspect-ui').then((m) => m.FileHashView));
const JwtInspectView = lazyComponent(() => import('./m6-2-inspect-ui').then((m) => m.JwtInspectView));
const TextRedactorView = lazyComponent(() => import('./m6-2-inspect-ui').then((m) => m.TextRedactorView));
const KeyPairGeneratorView = lazyComponent(() => import('./m6-2-keys-ui').then((m) => m.KeyPairGeneratorView));
const RsaKeyGeneratorView = lazyComponent(() => import('./m6-2-keys-ui').then((m) => m.RsaKeyGeneratorView));
const SshKeyGeneratorView = lazyComponent(() => import('./m6-2-keys-ui').then((m) => m.SshKeyGeneratorView));
const PassphraseGeneratorView = lazyComponent(() => import('./m6-2-passwords-ui').then((m) => m.PassphraseGeneratorView));
const PasswordGeneratorView = lazyComponent(() => import('./m6-2-passwords-ui').then((m) => m.PasswordGeneratorView));
const PinGeneratorView = lazyComponent(() => import('./m6-2-passwords-ui').then((m) => m.PinGeneratorView));
const RandomBase64View = lazyComponent(() => import('./m6-2-tokens-ui').then((m) => m.RandomBase64View));
const RandomHexView = lazyComponent(() => import('./m6-2-tokens-ui').then((m) => m.RandomHexView));
const RandomStringView = lazyComponent(() => import('./m6-2-tokens-ui').then((m) => m.RandomStringView));
const SecretGeneratorView = lazyComponent(() => import('./m6-2-tokens-ui').then((m) => m.SecretGeneratorView));
const TotpGeneratorView = lazyComponent(() => import('./m6-2-totp-ui').then((m) => m.TotpGeneratorView));

export default function BatchM62Ui(props: ToolComponentProps) {
  switch (props.tool.slug) {
    case 'decrypt-file':
      return <DecryptFileView {...props} />;
    case 'decrypt-text':
      return <DecryptTextView {...props} />;
    case 'encrypt-file':
      return <EncryptFileView {...props} />;
    case 'encrypt-text':
      return <EncryptTextView {...props} />;
    case 'exif-remover':
      return <ExifRemoverView {...props} />;
    case 'exif-viewer':
      return <ExifViewerView {...props} />;
    case 'file-hash':
      return <FileHashView {...props} />;
    case 'jwt-inspect':
      return <JwtInspectView />;
    case 'key-pair-generator':
      return <KeyPairGeneratorView />;
    case 'passphrase-generator':
      return <PassphraseGeneratorView />;
    case 'password-generator':
      return <PasswordGeneratorView />;
    case 'pin-generator':
      return <PinGeneratorView />;
    case 'random-base64':
      return <RandomBase64View />;
    case 'random-hex':
      return <RandomHexView />;
    case 'random-string':
      return <RandomStringView />;
    case 'rsa-key-generator':
      return <RsaKeyGeneratorView />;
    case 'secret-generator':
      return <SecretGeneratorView />;
    case 'ssh-key-generator':
      return <SshKeyGeneratorView />;
    case 'text-redactor':
      return <TextRedactorView {...props} />;
    case 'totp-generator':
      return <TotpGeneratorView />;
    default:
      return <PasswordGeneratorView />;
  }
}
