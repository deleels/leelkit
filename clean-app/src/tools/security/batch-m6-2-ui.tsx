import type { ToolComponentProps } from '../../types/tool';
import {
  DecryptFileView,
  DecryptTextView,
  EncryptFileView,
  EncryptTextView
} from './m6-2-aes-ui';
import { ExifRemoverView, ExifViewerView } from './m6-2-exif-ui';
import { FileHashView, JwtInspectView, TextRedactorView } from './m6-2-inspect-ui';
import {
  KeyPairGeneratorView,
  RsaKeyGeneratorView,
  SshKeyGeneratorView
} from './m6-2-keys-ui';
import {
  PassphraseGeneratorView,
  PasswordGeneratorView,
  PinGeneratorView
} from './m6-2-passwords-ui';
import {
  RandomBase64View,
  RandomHexView,
  RandomStringView,
  SecretGeneratorView
} from './m6-2-tokens-ui';
import { TotpGeneratorView } from './m6-2-totp-ui';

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
