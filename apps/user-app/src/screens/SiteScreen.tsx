import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ArrowLeft, ExternalLink, MapPin, Star } from 'lucide-react-native';
import { BottomSheet } from '../components/BottomSheet';
import { Banner, Button, Field } from '../components/account/ui';
import { api, type SiteItem, type SiteType } from '../services/api';
import { assetUrl } from '../config';
import { ob, font } from '../config/onboardingTheme';

export type SiteKind = 'blog' | 'careers' | 'partners' | 'testimonials';

const TYPE: Record<SiteKind, SiteType> = { blog: 'post', careers: 'job', partners: 'client', testimonials: 'testimonial' };
const TITLE: Record<SiteKind, string> = { blog: 'Blog and insights', careers: 'Careers', partners: 'Clients and partners', testimonials: 'Customer reviews' };
const EMPTY: Record<SiteKind, string> = {
  blog: 'No articles yet. Please check back soon.',
  careers: 'There are no open roles right now.',
  partners: 'Our partners will be listed here.',
  testimonials: 'Reviews will appear here.',
};
const date = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const paragraphs = (text: string) => String(text || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
const openLink = (url: string) => { if (/^https?:\/\//i.test(url)) Linking.openURL(url).catch(() => {}); };

/** The apply form for one job. It sends the same details as the website's form. */
function ApplySheet({ job, onClose }: { job: SiteItem; onClose: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', resumeLink: '', message: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.name.trim() || !form.email.trim() || !form.phone.trim()) return setError('Please fill in your name, email and phone number.');
    setState('sending');
    setError('');
    try {
      await api.applyForJob({ ...form, jobId: job.id });
      setState('sent');
    } catch (err: any) {
      setError(err.message || 'Could not send your application.');
      setState('idle');
    }
  };

  return (
    <BottomSheet title={`Apply: ${job.title}`} onClose={onClose}>
      {state === 'sent' ? (
        <>
          <Banner tone="ok" text="Application sent. We will contact you if there is a fit." />
          <Button label="Close" onPress={onClose} />
        </>
      ) : (
        <>
          <Field label="Full name" value={form.name} onChangeText={set('name')} autoComplete="name" />
          <Field label="Email" value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Field label="Phone number" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" />
          <Field label="Link to your résumé (optional, https://)" value={form.resumeLink} onChangeText={set('resumeLink')} keyboardType="url" autoCapitalize="none" />
          <Field label="Message" value={form.message} onChangeText={set('message')} maxLength={2000} multiline />
          <Text style={styles.sub}>We use these details only to consider your application.</Text>
          {!!error && <Banner tone="error" text={error} />}
          <Button label="Send application" onPress={submit} busy={state === 'sending'} />
        </>
      )}
    </BottomSheet>
  );
}

/** Blog, careers, partners and customer reviews: the pages the team writes in the admin site editor. */
export const SiteScreen: React.FC<{ kind: SiteKind }> = ({ kind }) => {
  const [items, setItems] = useState<SiteItem[] | null>(null);
  const [error, setError] = useState('');
  const [post, setPost] = useState<SiteItem | null>(null);
  const [applying, setApplying] = useState<SiteItem | null>(null);

  const load = useCallback(() => {
    setItems(null);
    setError('');
    api.getSiteContent(TYPE[kind]).then(setItems).catch((e) => setError(e.message || 'Could not load this page.'));
  }, [kind]);
  useEffect(() => { setPost(null); load(); }, [load]);

  if (post) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Pressable style={styles.back} onPress={() => setPost(null)} accessibilityRole="button">
          <ArrowLeft size={18} color={ob.text} />
          <Text style={styles.backText}>All articles</Text>
        </Pressable>
        {!!post.image && <Image source={{ uri: assetUrl(post.image) }} style={styles.cover} />}
        <Text style={styles.h1} accessibilityRole="header">{post.title}</Text>
        <Text style={styles.sub}>{date(post.createdAt)}{post.tag ? ` · ${post.tag}` : ''}</Text>
        {paragraphs(post.body || post.summary).map((p, i) => <Text key={i} style={styles.body}>{p}</Text>)}
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.h1} accessibilityRole="header">{TITLE[kind]}</Text>
      {items === null && !error && <ActivityIndicator color={ob.red} style={{ marginTop: 24 }} />}
      {!!error && (
        <View style={{ gap: 8 }}>
          <Banner tone="error" text={error} />
          <Button label="Try again" onPress={load} />
        </View>
      )}
      {items !== null && !error && items.length === 0 && <Text style={styles.sub}>{EMPTY[kind]}</Text>}

      {(items || []).map((item) => (
        <View key={item.id} style={styles.card}>
          {!!item.image && kind !== 'testimonials' && <Image source={{ uri: assetUrl(item.image) }} style={kind === 'partners' ? styles.logo : styles.cardImage} resizeMode={kind === 'partners' ? 'contain' : 'cover'} />}
          {kind === 'testimonials' && item.rating > 0 && (
            <View style={{ flexDirection: 'row' }} accessibilityLabel={`${item.rating} out of 5 stars`}>
              {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={16} color="#F5A524" fill={n <= item.rating ? '#F5A524' : 'transparent'} />)}
            </View>
          )}
          <Text style={styles.cardTitle}>{item.title}</Text>
          {kind === 'blog' && <Text style={styles.sub}>{date(item.createdAt)}{item.tag ? ` · ${item.tag}` : ''}</Text>}
          {kind === 'careers' && !!item.location && (
            <View style={styles.where}><MapPin size={14} color={ob.muted} /><Text style={styles.sub}>{item.location}</Text></View>
          )}
          {!!item.summary && <Text style={styles.body}>{item.summary}</Text>}
          {kind === 'testimonials' && !!item.body && <Text style={styles.body}>{item.body}</Text>}
          {kind === 'blog' && <Button kind="ghost" label="Read article" onPress={() => setPost(item)} />}
          {kind === 'careers' && (
            <>
              {paragraphs(item.body).map((p, i) => <Text key={i} style={styles.body}>{p}</Text>)}
              <Button label="Apply" onPress={() => setApplying(item)} />
            </>
          )}
          {kind === 'partners' && /^https?:\/\//i.test(item.link) && (
            <Pressable style={styles.visitBtn} onPress={() => openLink(item.link)} accessibilityRole="link" accessibilityLabel={`Visit ${item.title} website`}>
              <ExternalLink size={14} color={ob.redText} /><Text style={[styles.sub, { color: ob.redText }]}>Visit website</Text>
            </Pressable>
          )}
        </View>
      ))}

      {applying && <ApplySheet job={applying} onClose={() => setApplying(null)} />}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ob.surface },
  content: { padding: 16, gap: 12, paddingBottom: 110, width: '100%', maxWidth: ob.maxWidth, alignSelf: 'center' },
  h1: { fontSize: 24, lineHeight: 30, fontFamily: font.extrabold, color: ob.text },
  sub: { fontSize: 13, lineHeight: 19, fontFamily: font.regular, color: ob.muted },
  body: { fontSize: 14, lineHeight: 21, fontFamily: font.regular, color: ob.text },
  card: { backgroundColor: ob.bg, borderRadius: 18, borderWidth: 1, borderColor: ob.border, padding: 16, gap: 8 },
  cardTitle: { fontSize: 16, lineHeight: 22, fontFamily: font.bold, color: ob.text },
  cardImage: { width: '100%', height: 160, borderRadius: 12, backgroundColor: ob.surface },
  cover: { width: '100%', height: 200, borderRadius: 16, backgroundColor: ob.surface },
  logo: { width: 120, height: 60 },
  where: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28 },
  visitBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  backText: { fontSize: 14, fontFamily: font.semibold, color: ob.text },
});
