import React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import Markdown, { ASTNode } from 'react-native-markdown-display';
import SinagDiagram from './SinagDiagram';

export default function MarkdownRenderer({ content }: { content: string }) {
  
  const rules = {
    fence: (node: ASTNode, children: React.ReactNode[], parent: ASTNode[], styles: any) => {
      const language = (node as any).sourceInfo || node.attributes?.info || '';
      if (language === 'svg' || language === 'xml') {
        return (
          <SinagDiagram 
            key={node.key} 
            type="svg" 
            data={node.content} 
            altText="Interactive geometric diagram" 
          />
        );
      }
      
      // Default fallback for other code blocks
      return (
        <View key={node.key} style={styles.code_block}>
          <Text style={{ fontFamily: 'monospace', color: '#0f172a' }}>
            {node.content}
          </Text>
        </View>
      );
    }
  };

  return (
    <View style={styles.container}>
      <Markdown style={markdownStyles as any} rules={rules}>
        {content}
      </Markdown>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 10,
  },
});

const markdownStyles = {
  body: {
    fontSize: 16,
    color: '#334155',
    lineHeight: 26,
  },
  heading1: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 20,
    marginBottom: 10,
  },
  heading2: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 16,
    marginBottom: 8,
  },
  heading3: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
    marginTop: 12,
    marginBottom: 6,
  },
  paragraph: {
    marginBottom: 16,
  },
  bullet_list: {
    marginBottom: 16,
  },
  ordered_list: {
    marginBottom: 16,
  },
  list_item: {
    marginBottom: 8,
    lineHeight: 24,
  },
  code_inline: {
    backgroundColor: '#f1f5f9',
    color: '#0f172a',
    fontFamily: 'monospace',
    padding: 4,
    borderRadius: 4,
  },
  code_block: {
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    fontFamily: 'monospace',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  blockquote: {
    borderLeftWidth: 4,
    borderLeftColor: '#0061a5',
    backgroundColor: '#f0f9ff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 16,
    borderRadius: 4,
  },
  em: {
    fontStyle: 'italic',
  },
  strong: {
    fontWeight: 'bold',
  },
};
